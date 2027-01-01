import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import type { Db } from "../db/client.js";
import {
  directoryActivity,
  directoryActivityRun,
  directoryEnrollment,
  directoryUser,
} from "../db/schema/directory.js";
import { exam, examStudents } from "../db/schema/exam.js";
import { offeringHome } from "../db/schema/offering-home.js";
import { runGrading } from "../db/schema/run-grading.js";
import { studentRedo } from "../db/schema/student-redo.js";
import { ApiError } from "../middleware/errors.js";
import { checkMark } from "./gradebook.js";
import { listRevisions, type RunRevision } from "./run-revisions.js";
import type { Student } from "./results.js";
import { currentMarks, type RunMark } from "./run-marks.js";
import { yearMark, type Counted, type YearMark } from "./year-mark.js";

/** A whole course's marks (F55): what counts, each student's, and the year's
 *  mark they add up to. */

export interface MarkedActivity extends Counted {
  activityId: number;
  title: string;
  revisions: boolean;
  revisionsUntil: Date | null;
  /** An exam that is a recuperatorio (F58): the runs of this course it covers.
   *  Null is any other activity. */
  covers: number[] | null;
}

export interface RedoInput {
  title: string;
  value: number;
  feedback: string;
  /** Runs of this course. */
  covers: number[];
}

/** One given by hand, or what came of sitting one that is an exam (`runId`). */
type StudentRedo = RedoInput & { id: string; runId: number | null };

export interface StudentMarks extends Student {
  marks: (Omit<RunMark, "studentId"> & { runId: number })[];
  /** Oldest first. */
  redos: StudentRedo[];
  year: YearMark;
}

export interface CourseMarks {
  weight: number;
  /** `opensAt` is when students see the activity; null is a draft.
   *  `students` is who sits it, when not everybody. Both for its teachers. */
  activities: (MarkedActivity & {
    opensAt?: Date | null;
    students?: number[] | null;
  })[];
  students: StudentMarks[];
  revisions: RunRevision[];
}

/** Every mark, published or not: it is the teacher's. */
export async function readCourseMarks(
  db: Db,
  homeId: string,
  offeringId: number,
): Promise<CourseMarks> {
  const [activities, [home], redos, enrolled] = await Promise.all([
    markedActivities(db, offeringId),
    db
      .select({ weight: offeringHome.marksWeight })
      .from(offeringHome)
      .where(eq(offeringHome.id, homeId)),
    db
      .select()
      .from(studentRedo)
      .where(eq(studentRedo.offeringHomeId, homeId))
      .orderBy(asc(studentRedo.createdAt), asc(studentRedo.id)),
    db
      .selectDistinct({ id: directoryEnrollment.studentId })
      .from(directoryEnrollment)
      .where(eq(directoryEnrollment.offeringId, offeringId)),
  ]);
  const runIds = activities.map((one) => one.runId);
  const [marks, revisions] = await Promise.all([
    currentMarks(db, runIds),
    listRevisions(db, runIds),
  ]);
  const current = new Set(enrolled.map((one) => one.id));
  // One who left with something here stays on the list.
  const ids = new Set([
    ...current,
    ...marks
      .filter((one) => one.value !== null || one.absent)
      .map((one) => one.studentId),
    ...redos.map((one) => one.studentId),
  ]);
  const people = await db
    .select({
      id: directoryUser.id,
      name: directoryUser.name,
      surname: directoryUser.surname,
    })
    .from(directoryUser)
    .where(inArray(directoryUser.id, [...ids]));

  const { weight } = home!;
  return {
    weight,
    activities: activities.map(({ dueAt: _, ...one }) => one),
    revisions,
    students: people
      .map((person) => {
        const mine = marks.filter((one) => one.studentId === person.id);
        const again: StudentRedo[] = [
          ...redos.filter((one) => one.studentId === person.id),
          ...activities.flatMap(({ runId, title, covers, dueAt }) => {
            const sat = mine.find((one) => one.runId === runId);
            return covers && sat && sat.value !== null
              ? [
                  {
                    id: `run-${runId}`,
                    runId,
                    title,
                    value: sat.value,
                    feedback: sat.feedback,
                    covers,
                    // With no date yet, the last word.
                    createdAt: dueAt ?? new Date(8.64e15),
                  },
                ]
              : [];
          }),
        ]
          .map((one) => ({ runId: null, ...one }))
          .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
          .map(({ id, runId, title, value, feedback, covers }) => ({
            id,
            runId,
            title,
            value,
            feedback,
            covers,
          }));
        return {
          ...person,
          enrolled: current.has(person.id),
          marks: mine.map(({ runId, value, absent, feedback }) => ({
            runId,
            value,
            absent,
            feedback,
          })),
          redos: again,
          year: yearMark(
            weight,
            activities.filter((one) => one.covers === null),
            new Map(mine.map((one) => [one.runId, one.value])),
            again,
          ),
        };
      })
      .sort(
        (a, b) =>
          (a.surname ?? "").localeCompare(b.surname ?? "", "es") ||
          (a.name ?? "").localeCompare(b.name ?? "", "es"),
      ),
  };
}

/**
 * One student's own, as they may see it: only published marks count, and one
 * still to come is there without its mark, unless the activity itself is still
 * a draft. Null `student`: the caller is not one of its students.
 */
export async function readOwnMarks(
  db: Db,
  homeId: string,
  offeringId: number,
  studentId: number,
): Promise<Omit<CourseMarks, "students"> & { student: StudentMarks | null }> {
  const [home] = await db
    .select({ sections: offeringHome.sections })
    .from(offeringHome)
    .where(eq(offeringHome.id, homeId));
  if (!home?.sections?.includes("marks")) {
    throw new ApiError(404, "not_found", "Ese curso no lleva notas.");
  }
  const course = await readCourseMarks(db, homeId, offeringId);
  const now = new Date();
  const student = course.students.find((one) => one.id === studentId);
  const marked = new Set(student?.marks.map((one) => one.runId));
  const activities = course.activities
    .filter((one) => one.published || (one.opensAt && one.opensAt <= now))
    .filter(
      ({ runId, students }) =>
        !students || students.includes(studentId) || marked.has(runId),
    )
    // Who else sits it is not theirs to know.
    .map(({ opensAt: _, students: __, ...one }) => one);
  const shown = new Set(activities.map((one) => one.runId));
  const revisions = course.revisions.filter(
    (one) => shown.has(one.runId) && one.students.includes(studentId),
  );
  const { weight } = course;
  if (!student) return { weight, activities, revisions, student: null };

  const published = activities.filter((one) => one.published);
  const out = new Set(published.map((one) => one.runId));
  const marks = student.marks.filter((one) => out.has(one.runId));
  // One that covers nothing published would tell of a mark that is not out.
  const redos = student.redos
    .filter((one) => one.runId === null || out.has(one.runId))
    .map((one) => ({ ...one, covers: one.covers.filter((r) => out.has(r)) }))
    .filter((one) => one.covers.length > 0);
  return {
    weight,
    activities,
    revisions,
    student: {
      ...student,
      marks,
      redos,
      year: yearMark(
        weight,
        published.filter((one) => one.covers === null),
        new Map(marks.map((one) => [one.runId, one.value])),
        redos,
      ),
    },
  };
}

async function markedActivities(
  db: Db,
  offeringId: number,
): Promise<
  (MarkedActivity & {
    opensAt: Date | null;
    dueAt: Date | null;
    students: number[] | null;
  })[]
> {
  const rows = await db
    .select({
      runId: runGrading.runId,
      type: runGrading.type,
      compulsory: runGrading.compulsory,
      publishedAt: runGrading.resultsPublishedAt,
      revisions: runGrading.revisions,
      revisionsUntil: runGrading.revisionsUntil,
      opensAt: directoryActivityRun.publishedAt,
      activityId: directoryActivity.id,
      title: directoryActivity.title,
      dueAt: directoryActivityRun.dueAt,
      covers: exam.covers,
      students: examStudents.students,
    })
    .from(runGrading)
    .innerJoin(
      directoryActivityRun,
      and(
        eq(directoryActivityRun.id, runGrading.runId),
        eq(directoryActivityRun.offeringId, offeringId),
      ),
    )
    .innerJoin(
      directoryActivity,
      and(
        eq(directoryActivity.id, directoryActivityRun.activityId),
        isNull(directoryActivity.archivedAt),
      ),
    )
    .leftJoin(exam, eq(exam.activityId, directoryActivity.id))
    .leftJoin(examStudents, eq(examStudents.runId, runGrading.runId))
    .orderBy(asc(runGrading.runId));
  return rows.map(({ publishedAt, type, covers, ...row }) => ({
    ...row,
    covers: covers?.length
      ? rows
          .filter((one) => covers.includes(one.activityId))
          .map((one) => one.runId)
      : null,
    type: type as Counted["type"],
    published: publishedAt !== null,
  }));
}

export async function setMarksWeight(
  db: Db,
  homeId: string,
  weight: unknown,
): Promise<void> {
  if (
    typeof weight !== "number" ||
    !Number.isInteger(weight) ||
    weight < 0 ||
    weight > 100
  ) {
    throw invalid("El porcentaje es un número entero de 0 a 100.");
  }
  await db
    .update(offeringHome)
    .set({ marksWeight: weight })
    .where(eq(offeringHome.id, homeId));
}

/** Create a recuperatorio (`id` null) or change one. */
export async function saveRedo(
  db: Db,
  homeId: string,
  offeringId: number,
  studentId: number,
  id: string | null,
  recordedBy: number,
  input: RedoInput,
): Promise<void> {
  const { activities, students } = await readCourseMarks(
    db,
    homeId,
    offeringId,
  );
  if (!students.some((one) => one.id === studentId)) {
    throw new ApiError(404, "not_found", "Esa persona no cursa la materia.");
  }
  const runs = new Set(
    activities.filter((one) => one.covers === null).map((one) => one.runId),
  );
  if (!input.covers.every((one) => runs.has(one))) {
    throw invalid("Alguna de esas actividades no lleva nota en este curso.");
  }
  if (id === null) {
    await db
      .insert(studentRedo)
      .values({ ...input, offeringHomeId: homeId, studentId, recordedBy });
    return;
  }
  const changed = await db
    .update(studentRedo)
    .set({ ...input, recordedBy })
    .where(redoOf(homeId, studentId, id))
    .returning({ id: studentRedo.id });
  if (changed.length === 0) throw noRedo();
}

export async function deleteRedo(
  db: Db,
  homeId: string,
  studentId: number,
  id: string,
): Promise<void> {
  const removed = await db
    .delete(studentRedo)
    .where(redoOf(homeId, studentId, id))
    .returning({ id: studentRedo.id });
  if (removed.length === 0) throw noRedo();
}

const redoOf = (homeId: string, studentId: number, id: string) =>
  and(
    eq(studentRedo.id, id),
    eq(studentRedo.offeringHomeId, homeId),
    eq(studentRedo.studentId, studentId),
  );

/** Bodies are client-supplied; this is the whole of what is accepted. */
export function checkRedo(raw: unknown): RedoInput {
  const { title, value, feedback, covers } = (raw ?? {}) as Record<
    string,
    unknown
  >;
  if (typeof title !== "string" || title.trim() === "" || title.length > 200) {
    throw invalid("El recuperatorio necesita un nombre de hasta 200 letras.");
  }
  if (typeof feedback !== "string" || feedback.length > 2000) {
    throw invalid("El comentario es un texto de hasta 2000 letras.");
  }
  if (
    !Array.isArray(covers) ||
    covers.length === 0 ||
    covers.length > 100 ||
    !covers.every((one) => Number.isInteger(one))
  ) {
    throw invalid("Elegí al menos una actividad para recuperar.");
  }
  return {
    title: title.trim(),
    value: checkMark(value),
    feedback: feedback.trim(),
    covers: [...new Set(covers as number[])],
  };
}

function invalid(message: string): ApiError {
  return new ApiError(400, "invalid_body", message);
}

const noRedo = () =>
  new ApiError(404, "not_found", "No encontramos ese recuperatorio.");
