import { index, integer, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { campus } from "./_schema.js";

/**
 * Which activities are exams (F58). Everything else about one is an
 * activity's: its run's `due_at` is when the exam starts.
 *
 * Ids are tic-registry's (F52), so no foreign keys, as in `run_grading`.
 */
export const exam = campus.table("exam", {
  activityId: integer("activity_id").primaryKey(),
  /** The activities a recuperatorio replaces; none, and it is not one. */
  covers: integer("covers").array().notNull().default([]),
});

/** Who sits a recuperatorio in one course. No row is the whole course. */
export const examStudents = campus.table("exam_students", {
  runId: integer("run_id").primaryKey(),
  students: integer("students").array().notNull(),
});

/** What is asked in an exam: a text, with any files in it. */
export const examPaper = campus.table(
  "exam_paper",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    activityId: integer("activity_id").notNull(),
    title: text("title").notNull(),
    /** Markdown. */
    body: text("body").notNull(),
    /** The courses that sit this one. */
    runs: integer("runs").array().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("exam_paper_activity_idx").on(t.activityId)],
);

/** A course that can read its papers. No row is hidden. */
export const examPapersPublished = campus.table("exam_papers_published", {
  runId: integer("run_id").primaryKey(),
});
