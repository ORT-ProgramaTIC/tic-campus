import { and, desc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import type { Db } from "../db/client.js";
import {
  directoryActivity,
  directoryOffering,
} from "../db/schema/directory.js";
import { article } from "../db/schema/article.js";
import { offeringHome } from "../db/schema/offering-home.js";
import { programUnit } from "../db/schema/program-unit.js";
import { ApiError } from "../middleware/errors.js";

/**
 * The subject's program: ordered units, each a title and Markdown (F15).
 *
 * **It belongs to a subject and a school year, not to an offering.** Every
 * offering of that year shows these units, in this order, and the same units
 * group the offering's articles (F13). Only the current year's can be written:
 * a past year keeps the program it was taught with.
 *
 * F15 also lets an offering reorder or hide units *for itself*. That is not
 * here: it is a home-configuration control, `offerings/home.ts`, applied on top
 * of this read by `homeContent` — so the library screen keeps the library's
 * order.
 */

export interface Unit {
  id: string;
  year: number;
  title: string;
  contents: string;
  position: number;
}

/** Every year's units, newest year first. */
export async function readProgram(db: Db, subjectId: number): Promise<Unit[]> {
  return db
    .select({
      id: programUnit.id,
      year: programUnit.year,
      title: programUnit.title,
      contents: programUnit.contents,
      position: programUnit.position,
    })
    .from(programUnit)
    .where(eq(programUnit.subjectId, subjectId))
    .orderBy(desc(programUnit.year), programUnit.position);
}

/** The year whose program and articles may be written, or the refusal. */
export async function openYear(db: Db, subjectId: number): Promise<number> {
  const [open] = await db
    .select({ year: directoryOffering.year })
    .from(directoryOffering)
    .where(
      and(
        eq(directoryOffering.subjectId, subjectId),
        eq(directoryOffering.isCurrent, true),
      ),
    )
    .limit(1);
  if (!open) {
    throw new ApiError(
      409,
      "not_taught_now",
      "Esta materia no se dicta este año.",
    );
  }
  return open.year;
}

/** Which of `ids` are units of the program this home's offering shows. */
export function unitsOfHome(db: Db, homeId: string, ids: string[]) {
  return db
    .select({ id: programUnit.id })
    .from(programUnit)
    .innerJoin(
      directoryOffering,
      and(
        eq(directoryOffering.subjectId, programUnit.subjectId),
        eq(directoryOffering.year, programUnit.year),
      ),
    )
    .innerJoin(offeringHome, eq(offeringHome.offeringId, directoryOffering.id))
    .where(and(eq(offeringHome.id, homeId), inArray(programUnit.id, ids)));
}

export interface UnitInput {
  /** Absent for a new unit. */
  id?: string;
  title: string;
  contents: string;
}

/**
 * Write the current year's list in one call: array order is `position`, a unit with an
 * `id` is updated, one without is created.
 *
 * **It never deletes.** A teacher who loaded the program, and saves it after a
 * colleague added a unit, would otherwise wipe that unit — and with it, by
 * foreign key, every article filed under it. Unlike an article, a unit has no
 * version history to recover from, so the lost update would be silent and
 * final. Removing one is `deleteUnit`, which says no when it is in use.
 */
export async function writeProgram(
  db: Db,
  subjectId: number,
  units: UnitInput[],
): Promise<Unit[]> {
  const year = await openYear(db, subjectId);
  const given = units.flatMap((unit) => (unit.id ? [unit.id] : []));
  if (given.length > 0) {
    // Ids are client-supplied: one belonging to another subject's program, or to
    // a past year's, would otherwise be changed by the update below.
    const mine = await db
      .select({ id: programUnit.id })
      .from(programUnit)
      .where(
        and(
          eq(programUnit.subjectId, subjectId),
          eq(programUnit.year, year),
          inArray(programUnit.id, given),
        ),
      );
    if (mine.length !== new Set(given).size) {
      throw new ApiError(
        400,
        "unknown_unit",
        "Alguna de las unidades no es del programa de este año. Recargá el programa.",
      );
    }
  }

  await Promise.all(
    units.map((unit, position) =>
      unit.id
        ? db
            .update(programUnit)
            .set({ title: unit.title, contents: unit.contents, position })
            .where(eq(programUnit.id, unit.id))
        : db.insert(programUnit).values({
            subjectId,
            year,
            title: unit.title,
            contents: unit.contents,
            position,
          }),
    ),
  );
  return (await readProgram(db, subjectId)).filter((one) => one.year === year);
}

/**
 * Remove a unit of the current year, refusing while there are articles under it.
 *
 * The check is what keeps a foreign-key violation from surfacing as a 500 on
 * something a teacher can actually fix — the same shape `admin-offerings.ts`
 * uses before activating.
 */
export async function deleteUnit(
  db: Db,
  subjectId: number,
  unitId: string,
): Promise<void> {
  const year = await openYear(db, subjectId);
  // The instructions of an activity since deleted are on no screen to be moved.
  await db
    .update(article)
    .set({ programUnitId: null })
    .where(
      and(
        eq(article.programUnitId, unitId),
        isNotNull(article.activityId),
        sql`not exists (select 1 from ${directoryActivity}
          where ${directoryActivity.id} = ${article.activityId})`,
      ),
    );
  const inUse = await db
    .select({ one: article.id })
    .from(article)
    .where(eq(article.programUnitId, unitId))
    .limit(1);
  if (inUse.length > 0) {
    throw new ApiError(
      409,
      "unit_in_use",
      "Esa unidad tiene artículos o actividades. Movelos a otra unidad antes de borrarla.",
    );
  }

  const removed = await db
    .delete(programUnit)
    .where(
      and(
        eq(programUnit.id, unitId),
        eq(programUnit.subjectId, subjectId),
        eq(programUnit.year, year),
      ),
    )
    .returning({ id: programUnit.id });
  if (removed.length === 0) {
    throw new ApiError(404, "not_found", "No encontramos esa unidad.");
  }
}

/** Bodies are client-supplied; this is the whole of what is accepted. */
export function checkUnits(raw: unknown): UnitInput[] {
  if (!Array.isArray(raw)) {
    throw new ApiError(
      400,
      "invalid_body",
      "Esperábamos una lista de unidades.",
    );
  }
  if (raw.length > 200) {
    throw new ApiError(400, "invalid_body", "Son demasiadas unidades.");
  }
  return raw.map((unit: unknown) => {
    if (typeof unit !== "object" || unit === null) {
      throw new ApiError(
        400,
        "invalid_body",
        "Cada unidad tiene que ser un objeto.",
      );
    }
    const { id, title, contents } = unit as Record<string, unknown>;
    if (id !== undefined && !isUuid(id)) {
      throw new ApiError(
        400,
        "invalid_body",
        "El id de una unidad no es válido.",
      );
    }
    if (typeof title !== "string" || title.trim() === "") {
      throw new ApiError(
        400,
        "invalid_body",
        "Cada unidad necesita un título.",
      );
    }
    if (typeof contents !== "string") {
      throw new ApiError(
        400,
        "invalid_body",
        "El contenido de una unidad es texto.",
      );
    }
    return { ...(id === undefined ? {} : { id }), title, contents };
  });
}

export function isUuid(raw: unknown): raw is string {
  return (
    typeof raw === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(raw)
  );
}
