import { and, desc, eq, inArray } from "drizzle-orm";
import type { Db, Tx } from "../db/client.js";
import {
  directoryActivityRun,
  directoryEnrollment,
} from "../db/schema/directory.js";
import { exam, examStudents } from "../db/schema/exam.js";
import { runGrading } from "../db/schema/run-grading.js";
import { runResult } from "../db/schema/run-result.js";
import type { Grading } from "../library/grading.js";
import { ApiError } from "../middleware/errors.js";
import { checkMark } from "./gradebook.js";

/** Marking one activity in one course (F55), student by student. */

export interface RunMark {
  studentId: number;
  value: number | null;
  /** From an exam (F58). */
  absent: boolean;
  feedback: string;
}

export interface RunMarks {
  type: NonNullable<Grading["type"]>;
  /** Null while students do not see them. */
  publishedAt: Date | null;
  /** Who sits it, when it is not the whole course. */
  students: number[] | null;
  marks: RunMark[];
}

/** Each student's newest row in each run. One taken back stays, with no value. */
export function currentMarks(
  db: Db | Tx,
  runIds: number[],
): Promise<(RunMark & { runId: number })[]> {
  return db
    .selectDistinctOn([runResult.runId, runResult.studentId], {
      runId: runResult.runId,
      studentId: runResult.studentId,
      value: runResult.value,
      absent: runResult.absent,
      feedback: runResult.feedback,
    })
    .from(runResult)
    .where(inArray(runResult.runId, runIds))
    .orderBy(
      runResult.runId,
      runResult.studentId,
      desc(runResult.recordedAt),
      desc(runResult.id),
    );
}

export async function readRunMarks(
  db: Db,
  offeringId: number,
  runId: number,
): Promise<RunMarks> {
  const [grading, marks] = await Promise.all([
    gradingOf(db, offeringId, runId),
    currentMarks(db, [runId]),
  ]);
  return {
    ...grading,
    marks: marks.map(({ runId: _, ...mark }) => mark),
  };
}

export async function saveRunMark(
  db: Db,
  offeringId: number,
  runId: number,
  studentId: number,
  recordedBy: number,
  raw: unknown,
): Promise<void> {
  await gradingOf(db, offeringId, runId);
  await db.transaction(async (tx) => {
    // Held, so the type cannot change between the check and the mark.
    const [grading] = await tx
      .select({ type: runGrading.type })
      .from(runGrading)
      .where(eq(runGrading.runId, runId))
      .for("share");
    if (!grading) throw notMarked();
    const mark = checkRunMark(raw, grading.type as RunMarks["type"]);
    if (mark.absent) {
      const [sat] = await tx
        .select({ covers: exam.covers })
        .from(exam)
        .innerJoin(
          directoryActivityRun,
          eq(directoryActivityRun.activityId, exam.activityId),
        )
        .where(eq(directoryActivityRun.id, runId));
      if (!sat) {
        throw new ApiError(400, "invalid_body", "Solo se falta a un examen.");
      }
      // With no mark, what a recuperatorio covers stands.
      mark.value = sat.covers.length > 0 ? null : 1;
    }
    const [enrolled] = await tx
      .select({ id: directoryEnrollment.studentId })
      .from(directoryEnrollment)
      .where(
        and(
          eq(directoryEnrollment.offeringId, offeringId),
          eq(directoryEnrollment.studentId, studentId),
        ),
      )
      .limit(1);
    const [before] = await tx
      .select({ id: runResult.id })
      .from(runResult)
      .where(
        and(eq(runResult.runId, runId), eq(runResult.studentId, studentId)),
      )
      .limit(1);
    // One who left keeps the mark they had, and it can still be corrected.
    if (!enrolled && !before) {
      throw new ApiError(404, "not_found", "Esa persona no cursa la materia.");
    }
    await tx
      .insert(runResult)
      .values({ ...mark, runId, studentId, recordedBy });
  });
}

/** For the whole course at once: students see every mark, or none. */
export async function publishRunMarks(
  db: Db,
  offeringId: number,
  runId: number,
  published: boolean,
): Promise<void> {
  await gradingOf(db, offeringId, runId);
  await db
    .update(runGrading)
    .set({ resultsPublishedAt: published ? new Date() : null })
    .where(eq(runGrading.runId, runId));
}

/** The run is the client's to name: it has to be this offering's, and marked. */
async function gradingOf(
  db: Db,
  offeringId: number,
  runId: number,
): Promise<Omit<RunMarks, "marks">> {
  const [grading] = await db
    .select({
      type: runGrading.type,
      publishedAt: runGrading.resultsPublishedAt,
      students: examStudents.students,
    })
    .from(runGrading)
    .leftJoin(examStudents, eq(examStudents.runId, runGrading.runId))
    .innerJoin(
      directoryActivityRun,
      and(
        eq(directoryActivityRun.id, runGrading.runId),
        eq(directoryActivityRun.offeringId, offeringId),
      ),
    )
    .where(eq(runGrading.runId, runId));
  if (!grading) throw notMarked();
  return grading as Omit<RunMarks, "marks">;
}

export function checkRunMark(
  raw: unknown,
  type: RunMarks["type"],
): Omit<RunMark, "studentId"> {
  const {
    value,
    feedback,
    absent = false,
  } = (raw ?? {}) as Record<string, unknown>;
  if (typeof feedback !== "string" || feedback.length > 2000) {
    throw new ApiError(
      400,
      "invalid_body",
      "El comentario es un texto de hasta 2000 letras.",
    );
  }
  if (typeof absent !== "boolean" || (absent && type === "done")) {
    throw new ApiError(400, "invalid_body", "`absent` no es válido.");
  }
  if (absent || value === null) {
    return { value: null, absent, feedback: feedback.trim() };
  }
  if (type === "done" && value !== 0 && value !== 1) {
    throw new ApiError(400, "invalid_body", "Es hecha o no hecha.");
  }
  return {
    absent,
    value: type === "done" ? (value as number) : checkMark(value),
    feedback: feedback.trim(),
  };
}

const notMarked = () =>
  new ApiError(404, "not_found", "Esa actividad no lleva nota en este curso.");
