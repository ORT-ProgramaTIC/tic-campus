import { toLocal } from "../activities/dates.ts";
import { groupOf } from "../activities/mine.ts";
import type {
  Activity,
  ActivityRun,
  CourseMarks,
  MyActivity,
} from "../api/types.ts";

/** What Inicio picks out of the activities, for a student and for a teacher. */

export interface Work<A> {
  activity: A;
  run: A extends { runs: (infer R)[] } ? R : never;
}

/** The runs of these offerings that go on, archived activities aside. */
export function runsIn<A extends Activity | MyActivity>(
  activities: A[],
  offerings: Set<number>,
): Work<A>[] {
  return activities
    .filter((one) => !one.archived_at)
    .flatMap((activity) =>
      activity.runs
        .filter((run) => offerings.has(run.offering_id))
        .map((run) => ({ activity, run }) as Work<A>),
    );
}

type Dated = { run: Pick<ActivityRun, "due_at" | "ended_at"> };

/** Not due yet, the soonest first. */
export const upcoming = <W extends Dated>(work: W[], now: Date): W[] =>
  work
    .filter(
      ({ run }) => !run.ended_at && run.due_at && new Date(run.due_at) >= now,
    )
    .sort(byDue);

/** Not accepted yet. Those past their date too: it can still be done. */
export const toAccept = (work: Work<MyActivity>[], me: number) =>
  work.filter(({ run }) => !run.ended_at && !groupOf(run, me)?.accepted_at);

/** Marked activities past their date, until their marks are published; the
 *  oldest first, with how many students have theirs. */
export const toMark = (
  work: Work<Activity>[],
  courses: CourseMarks[],
  now: Date,
) =>
  work
    .filter(({ run }) => run.due_at && new Date(run.due_at) < now)
    .flatMap((one) => {
      const course = courses.find((c) =>
        c.activities.some((a) => a.runId === one.run.id && !a.published),
      );
      if (!course) return [];
      const marked = course.students.filter((student) =>
        student.marks.some((m) => m.runId === one.run.id && m.value !== null),
      ).length;
      return [{ ...one, marked, total: course.students.length }];
    })
    .sort(byDue);

const byDue = (a: Dated, b: Dated) =>
  Date.parse(a.run.due_at!) - Date.parse(b.run.due_at!);

/** `Hoy`, `Mañana`, `En 5 días`, by the calendar and not by the hour. */
export function daysLeft(due: string, now: Date): string {
  const day = (instant: string) =>
    Date.parse(toLocal(instant).slice(0, 10)) / 86_400_000;
  const days = day(due) - day(now.toISOString());
  return days <= 0 ? "Hoy" : days === 1 ? "Mañana" : `En ${days} días`;
}
