import { asc, eq, sql } from "drizzle-orm";
import type { Db } from "../db/client.js";
import {
  directoryCourse,
  directoryEnrollment,
  directoryOffering,
  directoryOfferingCourse,
  directoryOfferingTimeSlot,
  directorySubject,
  directoryTeacherOffering,
  directoryTimeSlotTeacher,
  directoryUser,
} from "../db/schema/directory.js";
import type { Actor } from "./access.js";

/**
 * The week's classes (F61): every offering of the current year, activated in
 * campus or not. BurocraTIC is where they are edited.
 */
export interface ClassSlot {
  offeringId: number;
  subjectName: string;
  offeringName: string | null;
  courseNames: string[];
  /** `mandatory` | `optional`. */
  kind: string;
  /** `first` | `second` | `full`. */
  termKind: string;
  /** `monday`…`friday`. */
  day: string;
  /** 1–6. */
  block: number;
  classroom: string | null;
  teachers: string[];
  /** What the caller is there as, if at all. */
  mine: "student" | "teacher" | null;
}

/** A module's own teachers, or the offering's when it names none: an override,
 *  never both (tic-registry `docs/CONSISTENCY.md`). */
const taughtBy = <T>(what: ReturnType<typeof sql>) => sql<T>`coalesce(
  (select ${what} from ${directoryTimeSlotTeacher}
     join ${directoryUser} on ${directoryUser.id} = ${directoryTimeSlotTeacher.teacherId}
    where ${directoryTimeSlotTeacher.timeSlotId} = ${directoryOfferingTimeSlot.id}),
  (select ${what} from ${directoryTeacherOffering}
     join ${directoryUser} on ${directoryUser.id} = ${directoryTeacherOffering.teacherId}
    where ${directoryTeacherOffering.offeringId} = ${directoryOffering.id}))`;

export async function readTimetable(
  db: Db,
  actor: Actor | null,
): Promise<ClassSlot[]> {
  const me = actor?.userId ?? null;
  // The token says who is a student, as in `listMine`.
  const studies = actor?.roles.includes("student")
    ? sql<boolean>`exists (select 1 from ${directoryEnrollment}
        where ${directoryEnrollment.studentId} = ${me}
          and ${directoryEnrollment.offeringId} = ${directoryOffering.id})`
    : sql<boolean>`false`;
  const rows = await db
    .select({
      offeringId: directoryOffering.id,
      subjectName: directorySubject.name,
      offeringName: directoryOffering.name,
      courseNames: sql<string[]>`coalesce((
        select array_agg(${directoryCourse.name} order by ${directoryCourse.name})
        from ${directoryOfferingCourse}
        join ${directoryCourse} on ${directoryCourse.id} = ${directoryOfferingCourse.courseId}
        where ${directoryOfferingCourse.offeringId} = ${directoryOffering.id}), '{}')`,
      kind: directoryOffering.kind,
      termKind: directoryOffering.termKind,
      day: directoryOfferingTimeSlot.day,
      block: directoryOfferingTimeSlot.slot,
      classroom: directoryOfferingTimeSlot.classroom,
      teachers: taughtBy<string[] | null>(
        sql`array_agg(concat_ws(' ', ${directoryUser.name}, ${directoryUser.surname})
              order by ${directoryUser.surname}, ${directoryUser.name})`,
      ),
      teaches: taughtBy<boolean | null>(
        sql`bool_or(${directoryUser.id} = ${me}::int)`,
      ),
      studies,
    })
    .from(directoryOfferingTimeSlot)
    .innerJoin(
      directoryOffering,
      eq(directoryOffering.id, directoryOfferingTimeSlot.offeringId),
    )
    .innerJoin(
      directorySubject,
      eq(directorySubject.id, directoryOffering.subjectId),
    )
    .where(eq(directoryOffering.isCurrent, true))
    .orderBy(asc(directorySubject.name), asc(directoryOfferingTimeSlot.id));
  return rows.map(({ teachers, teaches, studies: s, ...row }) => ({
    ...row,
    // A person may have no name yet.
    teachers: (teachers ?? []).filter(Boolean),
    mine: s ? "student" : teaches ? "teacher" : null,
  }));
}
