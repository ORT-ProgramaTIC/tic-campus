import { and, arrayContains, asc, eq, inArray, not, sql } from "drizzle-orm";
import type { Db } from "../db/client.js";
import {
  directoryActivity,
  directoryActivityRun,
  directoryEnrollment,
} from "../db/schema/directory.js";
import {
  exam,
  examPaper,
  examPapersPublished,
  examStudents,
} from "../db/schema/exam.js";
import { ApiError } from "../middleware/errors.js";
import { checkArticle } from "./articles.js";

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

export interface Paper {
  id: string;
  title: string;
  /** Markdown. */
  body: string;
}

const PAPER = {
  id: examPaper.id,
  title: examPaper.title,
  body: examPaper.body,
};

/** An exam's papers, hidden ones too: for who teaches the subject. */
export async function examPapers(
  db: Db,
  subjectId: number,
  activityId: number,
): Promise<{ papers: (Paper & { runs: number[] })[]; published: number[] }> {
  const runs = await runsOfExam(db, subjectId, activityId);
  const [papers, published] = await Promise.all([
    db
      .select({ ...PAPER, runs: examPaper.runs })
      .from(examPaper)
      .where(eq(examPaper.activityId, activityId))
      .orderBy(asc(examPaper.createdAt)),
    db
      .select()
      .from(examPapersPublished)
      .where(inArray(examPapersPublished.runId, runs)),
  ]);
  return { papers, published: published.map((one) => one.runId) };
}

/** What a course can read of an activity's papers: none until published. */
export const publishedPapers = (
  db: Db,
  offeringId: number,
  activityId: number,
): Promise<Paper[]> =>
  db
    .select(PAPER)
    .from(examPaper)
    .innerJoin(
      directoryActivityRun,
      and(
        eq(directoryActivityRun.activityId, examPaper.activityId),
        eq(directoryActivityRun.offeringId, offeringId),
      ),
    )
    .innerJoin(
      examPapersPublished,
      eq(examPapersPublished.runId, directoryActivityRun.id),
    )
    .where(
      and(
        eq(examPaper.activityId, activityId),
        sql`${directoryActivityRun.id} = any(${examPaper.runs})`,
      ),
    )
    .orderBy(asc(examPaper.createdAt));

/**
 * `id` null creates it.
 *
 * shortcut: the last save wins, add a base version as articles have when two
 * teachers write the same paper at once.
 */
export async function savePaper(
  db: Db,
  subjectId: number,
  activityId: number,
  id: string | null,
  input: Omit<Paper, "id"> & { runs: number[] },
): Promise<void> {
  const mine = await runsOfExam(db, subjectId, activityId);
  if (!input.runs.every((one) => mine.includes(one))) {
    throw invalid("Alguno de esos cursos no tiene este examen.");
  }
  if (id === null) {
    await db.insert(examPaper).values({ activityId, ...input });
    return;
  }
  const saved = await db
    .update(examPaper)
    .set(input)
    .where(and(eq(examPaper.id, id), eq(examPaper.activityId, activityId)))
    .returning({ id: examPaper.id });
  if (!saved.length) throw noPaper();
}

export async function deletePaper(
  db: Db,
  subjectId: number,
  activityId: number,
  id: string,
): Promise<void> {
  await runsOfExam(db, subjectId, activityId);
  const gone = await db
    .delete(examPaper)
    .where(and(eq(examPaper.id, id), eq(examPaper.activityId, activityId)))
    .returning({ id: examPaper.id });
  if (!gone.length) throw noPaper();
}

export async function publishPapers(
  db: Db,
  subjectId: number,
  activityId: number,
  runId: number,
  published: boolean,
): Promise<void> {
  const mine = await runsOfExam(db, subjectId, activityId);
  if (!mine.includes(runId)) throw noPaper();
  await (published
    ? db.insert(examPapersPublished).values({ runId }).onConflictDoNothing()
    : db
        .delete(examPapersPublished)
        .where(eq(examPapersPublished.runId, runId)));
}

/** Refuses an activity that is not an exam of this subject. */
async function runsOfExam(
  db: Db,
  subjectId: number,
  activityId: number,
): Promise<number[]> {
  const rows = await db
    .select({ run: directoryActivityRun.id })
    .from(exam)
    .innerJoin(directoryActivity, eq(directoryActivity.id, exam.activityId))
    .leftJoin(
      directoryActivityRun,
      eq(directoryActivityRun.activityId, exam.activityId),
    )
    .where(
      and(
        eq(exam.activityId, activityId),
        eq(directoryActivity.subjectId, subjectId),
      ),
    );
  if (!rows.length) {
    throw new ApiError(404, "not_found", "No encontramos ese examen.");
  }
  return rows.flatMap((one) => one.run ?? []);
}

const noPaper = () =>
  new ApiError(404, "not_found", "No encontramos ese enunciado.");

export function checkPaper(
  raw: unknown,
): Omit<Paper, "id"> & { runs: number[] } {
  const { title, body } = checkArticle(raw);
  if (!body.trim()) throw invalid("Falta el texto.");
  const runs = checkIds(((raw ?? {}) as { runs?: unknown }).runs);
  if (!runs.length) throw invalid("Elegí al menos un curso.");
  return { title, body, runs };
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
