import { and, eq, inArray } from "drizzle-orm";
import type { Db } from "../db/client.js";
import {
  directoryActivity,
  directoryActivityRun,
  directoryOffering,
} from "../db/schema/directory.js";
import { runGrading } from "../db/schema/run-grading.js";
import { currentMarks } from "../offerings/run-marks.js";
import { ApiError } from "../middleware/errors.js";

/** How a subject's activities are marked, course by course (F55). */

/** Done or not done, and a mark from 1 to 10. */
export const GRADING_TYPES = ["done", "numeric"] as const;

export interface Grading {
  runId: number;
  /** Null is not marked. */
  type: (typeof GRADING_TYPES)[number] | null;
  compulsory: boolean;
}

/** Every marked run's, whatever its year. */
export async function readGrading(
  db: Db,
  subjectId: number,
): Promise<Grading[]> {
  const rows = await db
    .select({
      runId: runGrading.runId,
      type: runGrading.type,
      compulsory: runGrading.compulsory,
    })
    .from(runGrading)
    .innerJoin(
      directoryActivityRun,
      eq(directoryActivityRun.id, runGrading.runId),
    )
    .innerJoin(
      directoryActivity,
      and(
        eq(directoryActivity.id, directoryActivityRun.activityId),
        eq(directoryActivity.subjectId, subjectId),
      ),
    );
  return rows as Grading[];
}

/** The runs named and no others, all of them or none. */
export async function writeGrading(
  db: Db,
  subjectId: number,
  runs: Grading[],
): Promise<void> {
  const ids = [...new Set(runs.map((one) => one.runId))];
  const mine = await db
    .select({ id: directoryActivityRun.id })
    .from(directoryActivityRun)
    .innerJoin(
      directoryOffering,
      and(
        eq(directoryOffering.id, directoryActivityRun.offeringId),
        eq(directoryOffering.subjectId, subjectId),
        eq(directoryOffering.isCurrent, true),
      ),
    )
    .where(inArray(directoryActivityRun.id, ids));
  if (mine.length !== ids.length) {
    throw new ApiError(
      404,
      "not_found",
      "Ese curso no es de esta materia y este año.",
    );
  }
  await db.transaction(async (tx) => {
    for (const { runId, type, compulsory } of runs) {
      const [before] = await tx
        .select({ type: runGrading.type })
        .from(runGrading)
        .where(eq(runGrading.runId, runId))
        .for("update");
      // A 1 would turn from done into the lowest mark there is.
      if (
        before &&
        before.type !== type &&
        (await currentMarks(tx, [runId])).some((one) => one.value !== null)
      ) {
        throw new ApiError(
          409,
          "has_marks",
          "Ese curso ya tiene notas: borralas para cambiar la calificación.",
        );
      }
      if (type === null) {
        await tx.delete(runGrading).where(eq(runGrading.runId, runId));
      } else {
        await tx
          .insert(runGrading)
          .values({ runId, type, compulsory })
          .onConflictDoUpdate({
            target: runGrading.runId,
            set: { type, compulsory },
          });
      }
    }
  });
}

/** Bodies are client-supplied; this is the whole of what is accepted. */
export function checkGrading(raw: unknown): Grading[] {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 100) {
    throw invalid("Esperábamos una lista de hasta 100 cursos.");
  }
  return raw.map((one: unknown) => {
    const { runId, type, compulsory } = (one ?? {}) as Record<string, unknown>;
    if (
      typeof runId !== "number" ||
      !Number.isInteger(runId) ||
      runId < 1 ||
      runId > 2_147_483_647
    ) {
      throw invalid("`runId` no es válido.");
    }
    if (
      type !== null &&
      !(GRADING_TYPES as readonly unknown[]).includes(type)
    ) {
      throw invalid("`type` no es válido.");
    }
    if (typeof compulsory !== "boolean" || (compulsory && type !== "done")) {
      throw invalid("Solo una actividad hecha / no hecha es obligatoria.");
    }
    return { runId, type: type as Grading["type"], compulsory };
  });
}

function invalid(message: string): ApiError {
  return new ApiError(400, "invalid_body", message);
}
