import { and, arrayContains, eq, inArray, not } from "drizzle-orm";
import type { Db } from "../db/client.js";
import {
  directoryActivity,
  directoryActivityRun,
  directoryEnrollment,
} from "../db/schema/directory.js";
import { exam, examStudents } from "../db/schema/exam.js";
import { ApiError } from "../middleware/errors.js";

export interface Exam {
  activityId: number;
  /** The activities a recuperatorio replaces; none, and it is not one. */
  covers: number[];
}

/** Every exam, by ids alone: that tells nobody anything about one they cannot
 *  see. */
export const readExams = (db: Db): Promise<Exam[]> => db.select().from(exam);

export async function saveExam(
  db: Db,
  subjectId: number,
  activityId: number,
  covers: number[],
): Promise<void> {
  const ids = [activityId, ...covers];
  const mine = await db
    .select({ id: directoryActivity.id })
    .from(directoryActivity)
    .where(
      and(
        inArray(directoryActivity.id, ids),
        eq(directoryActivity.subjectId, subjectId),
      ),
    );
  if (mine.length !== new Set(ids).size) {
    throw new ApiError(404, "not_found", "No encontramos esa actividad.");
  }
  // One over another would be a chain to follow.
  const exams = await readExams(db);
  if (
    covers.includes(activityId) ||
    exams.some((one) => one.covers.length && covers.includes(one.activityId)) ||
    (covers.length && exams.some((one) => one.covers.includes(activityId)))
  ) {
    throw invalid("Un recuperatorio no puede recuperar otro.");
  }
  await db
    .insert(exam)
    .values({ activityId, covers })
    .onConflictDoUpdate({ target: exam.activityId, set: { covers } });
}

/** Who sits a recuperatorio in this course; null is everybody. */
export async function setExamStudents(
  db: Db,
  offeringId: number,
  runId: number,
  students: number[] | null,
): Promise<void> {
  const [retake] = await db
    .select({ covers: exam.covers })
    .from(directoryActivityRun)
    .innerJoin(exam, eq(exam.activityId, directoryActivityRun.activityId))
    .where(
      and(
        eq(directoryActivityRun.id, runId),
        eq(directoryActivityRun.offeringId, offeringId),
      ),
    );
  if (!retake?.covers.length) {
    throw new ApiError(404, "not_found", "No encontramos ese recuperatorio.");
  }
  if (students === null) {
    await db.delete(examStudents).where(eq(examStudents.runId, runId));
    return;
  }
  const enrolled = await db
    .selectDistinct({ id: directoryEnrollment.studentId })
    .from(directoryEnrollment)
    .where(
      and(
        eq(directoryEnrollment.offeringId, offeringId),
        inArray(directoryEnrollment.studentId, students),
      ),
    );
  if (enrolled.length !== students.length) {
    throw invalid("Alguna de esas personas no cursa la materia.");
  }
  await db
    .insert(examStudents)
    .values({ runId, students })
    .onConflictDoUpdate({ target: examStudents.runId, set: { students } });
}

/** The runs of the recuperatorios that others of their course sit. */
export async function excusedRuns(db: Db, userId: number): Promise<number[]> {
  const rows = await db
    .selectDistinct({ id: examStudents.runId })
    .from(examStudents)
    .innerJoin(
      directoryActivityRun,
      eq(directoryActivityRun.id, examStudents.runId),
    )
    .innerJoin(
      directoryEnrollment,
      and(
        eq(directoryEnrollment.offeringId, directoryActivityRun.offeringId),
        eq(directoryEnrollment.studentId, userId),
      ),
    )
    .where(not(arrayContains(examStudents.students, [userId])));
  return rows.map((one) => one.id);
}

/** Bodies are client-supplied; this is the whole of what is accepted. */
export function checkCovers(raw: unknown): number[] {
  return checkIds(((raw ?? {}) as { covers?: unknown }).covers);
}

export function checkStudents(raw: unknown): number[] | null {
  const { students } = (raw ?? {}) as { students?: unknown };
  if (students === null) return null;
  const ids = checkIds(students);
  if (ids.length === 0) throw invalid("Elegí al menos una persona.");
  return ids;
}

function checkIds(raw: unknown): number[] {
  if (
    !Array.isArray(raw) ||
    raw.length > 200 ||
    !raw.every(
      (one) => Number.isInteger(one) && one > 0 && one <= 2_147_483_647,
    )
  ) {
    throw invalid("Esperábamos una lista de hasta 200.");
  }
  return [...new Set(raw as number[])];
}

function invalid(message: string): ApiError {
  return new ApiError(400, "invalid_body", message);
}
