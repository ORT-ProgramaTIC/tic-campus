import { integer } from "drizzle-orm/pg-core";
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
