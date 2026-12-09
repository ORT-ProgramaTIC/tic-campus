import { and, asc, eq, gte, inArray, sql } from "drizzle-orm";
import type { Db } from "../db/client.js";
import {
  directoryEnrollment,
  directoryOffering,
  directoryTeacherOffering,
  directoryUser,
} from "../db/schema/directory.js";
import { intensificationSlot } from "../db/schema/intensification.js";
import { ApiError } from "../middleware/errors.js";
import type { Actor } from "./access.js";
import { listForAdmin, type OfferingSummary } from "./catalog.js";
import { isUniqueViolation } from "./gradebook.js";

/**
 * Intensificación (2026's December and February): which of an offering's
 * teachers are in, on which date and block, and where.
 *
 * **Who edits is resource-shaped, as in `access.ts`:** an admin, or anybody who
 * teaches a current offering. Any teacher edits any row — the people who load
 * December's schedule are rarely the ones in it.
 *
 * **"Current" is the directory's `is_current`**, which holds the school year
 * through February, so this year's offerings and enrolments still answer then.
 */

const TEXT_MAX = 200;

export interface IntensificationInput {
  date: string;
  block: number;
  offeringId: number;
  teacherIds: number[];
  ambito: string | null;
  note: string | null;
}

export type IntensificationPatch = Partial<
  Pick<IntensificationInput, "teacherIds" | "ambito" | "note">
>;

function invalid(message: string): ApiError {
  return new ApiError(400, "invalid_body", message);
}

const isId = (raw: unknown): raw is number =>
  Number.isInteger(raw) && (raw as number) > 0;

/** A real weekday: `2026-02-30` round-trips to March and is refused. */
function isWeekday(raw: unknown): raw is string {
  if (typeof raw !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return false;
  const day = new Date(`${raw}T00:00:00Z`);
  return (
    !Number.isNaN(day.getTime()) &&
    day.toISOString().slice(0, 10) === raw &&
    day.getUTCDay() >= 1 &&
    day.getUTCDay() <= 5
  );
}

/** Trimmed, empty is `null`, at most `TEXT_MAX`. */
function optionalText(raw: unknown, name: string): string | null {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== "string") throw invalid(`${name} tiene que ser texto.`);
  const text = raw.trim();
  if (text.length > TEXT_MAX) {
    throw invalid(`${name} tiene ${TEXT_MAX} caracteres como máximo.`);
  }
  return text || null;
}

function teacherIdsFrom(raw: unknown): number[] {
  if (!Array.isArray(raw) || raw.length === 0 || !raw.every(isId)) {
    throw invalid("Elegí al menos un docente.");
  }
  return [...new Set(raw)];
}

/** The shape of a new entry. Whether the ids exist is `create`'s question. */
export function checkEntry(raw: unknown): IntensificationInput {
  const body = (raw ?? {}) as Record<string, unknown>;
  if (!isWeekday(body.date))
    throw invalid("La fecha tiene que ser un día hábil.");
  if (
    !Number.isInteger(body.block) ||
    (body.block as number) < 1 ||
    (body.block as number) > 6
  ) {
    throw invalid("El bloque va de 1 a 6.");
  }
  if (!isId(body.offeringId)) throw invalid("Elegí una materia.");
  return {
    date: body.date,
    block: body.block as number,
    offeringId: body.offeringId,
    teacherIds: teacherIdsFrom(body.teacherIds),
    ambito: optionalText(body.ambito, "El ámbito"),
    note: optionalText(body.note, "La nota"),
  };
}

/** Only the keys sent change; date, block and offering never do. */
export function checkPatch(raw: unknown): IntensificationPatch {
  const body = (raw ?? {}) as Record<string, unknown>;
  const patch: IntensificationPatch = {};
  if ("teacherIds" in body) patch.teacherIds = teacherIdsFrom(body.teacherIds);
  if ("ambito" in body) patch.ambito = optionalText(body.ambito, "El ámbito");
  if ("note" in body) patch.note = optionalText(body.note, "La nota");
  return patch;
}

/** Teaches any current offering, or is an admin. */
export async function canEditIntensification(
  db: Db,
  actor: Actor,
): Promise<boolean> {
  if (actor.isAdmin) return true;
  const rows = await db
    .select({ one: directoryTeacherOffering.id })
    .from(directoryTeacherOffering)
    .innerJoin(
      directoryOffering,
      eq(directoryOffering.id, directoryTeacherOffering.offeringId),
    )
    .where(
      and(
        eq(directoryTeacherOffering.teacherId, actor.userId),
        eq(directoryOffering.isCurrent, true),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

export interface TeacherOption {
  id: number;
  name: string;
  /** The current offerings they teach: what the form pre-loads. */
  offeringIds: number[];
}

/** Everybody teaching a current offering, `Apellido, Nombre`. */
export async function currentTeachers(db: Db): Promise<TeacherOption[]> {
  const rows = await db
    .select({
      id: directoryUser.id,
      name: directoryUser.name,
      surname: directoryUser.surname,
      email: directoryUser.email,
      offeringIds: sql<
        number[]
      >`array_agg(distinct ${directoryTeacherOffering.offeringId})`,
    })
    .from(directoryTeacherOffering)
    .innerJoin(
      directoryOffering,
      eq(directoryOffering.id, directoryTeacherOffering.offeringId),
    )
    .innerJoin(
      directoryUser,
      eq(directoryUser.id, directoryTeacherOffering.teacherId),
    )
    .where(eq(directoryOffering.isCurrent, true))
    .groupBy(
      directoryUser.id,
      directoryUser.name,
      directoryUser.surname,
      directoryUser.email,
    );
  return rows
    .map((row) => ({
      id: row.id,
      name: displayName(row),
      offeringIds: row.offeringIds,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "es"));
}

function displayName(user: {
  name: string | null;
  surname: string | null;
  email: string;
}): string {
  if (user.surname && user.name) return `${user.surname}, ${user.name}`;
  return user.surname ?? user.name ?? user.email;
}

/** Every current offering, activated in campus or not: December has them all. */
export async function currentOfferings(db: Db): Promise<OfferingSummary[]> {
  return (await listForAdmin(db, undefined)).map(
    ({ activated: _, ...offering }) => offering,
  );
}

export interface IntensificationEntry {
  id: string;
  date: string;
  block: number;
  offering: OfferingSummary;
  teachers: { id: number; name: string }[];
  ambito: string | null;
  note: string | null;
}

/**
 * From today on (in Buenos Aires), oldest first. `onlyFor` limits it to a
 * student's offerings; `undefined` is everything, for teachers.
 */
export async function listEntries(
  db: Db,
  offerings: OfferingSummary[],
  onlyFor?: number[],
): Promise<IntensificationEntry[]> {
  if (onlyFor?.length === 0) return [];
  const today = sql`(now() at time zone 'America/Argentina/Buenos_Aires')::date`;
  const rows = await db
    .select()
    .from(intensificationSlot)
    .where(
      and(
        gte(intensificationSlot.date, today),
        onlyFor ? inArray(intensificationSlot.offeringId, onlyFor) : undefined,
      ),
    )
    .orderBy(asc(intensificationSlot.date), asc(intensificationSlot.block));

  const ids = [...new Set(rows.flatMap((row) => row.teacherIds))];
  const people =
    ids.length === 0
      ? []
      : await db
          .select({
            id: directoryUser.id,
            name: directoryUser.name,
            surname: directoryUser.surname,
            email: directoryUser.email,
          })
          .from(directoryUser)
          .where(inArray(directoryUser.id, ids));
  const names = new Map(people.map((user) => [user.id, displayName(user)]));
  const byId = new Map(offerings.map((one) => [one.offeringId, one]));

  return rows.flatMap((row) => {
    const offering = byId.get(row.offeringId);
    // A row whose offering is no longer current is last year's; not shown.
    if (!offering) return [];
    return [
      {
        id: row.id,
        date: row.date,
        block: row.block,
        offering,
        teachers: row.teacherIds.map((id) => ({
          id,
          name: names.get(id) ?? "Docente",
        })),
        ambito: row.ambito,
        note: row.note,
      },
    ];
  });
}

/** The current offerings a student is enrolled in. */
export async function enrolledOfferingIds(
  db: Db,
  studentId: number,
): Promise<number[]> {
  const rows = await db
    .selectDistinct({ id: directoryEnrollment.offeringId })
    .from(directoryEnrollment)
    .innerJoin(
      directoryOffering,
      eq(directoryOffering.id, directoryEnrollment.offeringId),
    )
    .where(
      and(
        eq(directoryEnrollment.studentId, studentId),
        eq(directoryOffering.isCurrent, true),
      ),
    );
  return rows.map((row) => row.id);
}

async function checkIds(
  db: Db,
  offeringId: number | undefined,
  teacherIds: number[] | undefined,
): Promise<void> {
  if (offeringId !== undefined) {
    const found = await db
      .select({ id: directoryOffering.id })
      .from(directoryOffering)
      .where(
        and(
          eq(directoryOffering.id, offeringId),
          eq(directoryOffering.isCurrent, true),
        ),
      );
    if (found.length === 0) throw invalid("Esa materia no es de este año.");
  }
  if (teacherIds !== undefined) {
    const known = new Set((await currentTeachers(db)).map((t) => t.id));
    if (!teacherIds.every((id) => known.has(id))) {
      throw invalid("Uno de los docentes no da clases este año.");
    }
  }
}

const DUPLICATE = () =>
  new ApiError(
    409,
    "duplicate_entry",
    "Esa materia ya tiene este bloque: editalo en vez de agregarlo de nuevo.",
  );

export async function createEntry(
  db: Db,
  input: IntensificationInput,
  createdBy: number,
): Promise<string> {
  await checkIds(db, input.offeringId, input.teacherIds);
  try {
    const [row] = await db
      .insert(intensificationSlot)
      .values({ ...input, createdBy })
      .returning({ id: intensificationSlot.id });
    return row!.id;
  } catch (cause) {
    if (isUniqueViolation(cause)) throw DUPLICATE();
    throw cause;
  }
}

const NOT_FOUND = () => new ApiError(404, "not_found", "No encontrado.");

export async function updateEntry(
  db: Db,
  id: string,
  patch: IntensificationPatch,
): Promise<void> {
  await checkIds(db, undefined, patch.teacherIds);
  if (Object.keys(patch).length === 0) return;
  const done = await db
    .update(intensificationSlot)
    .set(patch)
    .where(eq(intensificationSlot.id, id))
    .returning({ id: intensificationSlot.id });
  if (done.length === 0) throw NOT_FOUND();
}

export async function deleteEntry(db: Db, id: string): Promise<void> {
  const done = await db
    .delete(intensificationSlot)
    .where(eq(intensificationSlot.id, id))
    .returning({ id: intensificationSlot.id });
  if (done.length === 0) throw NOT_FOUND();
}
