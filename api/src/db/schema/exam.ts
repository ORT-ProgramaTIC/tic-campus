import { integer } from "drizzle-orm/pg-core";
import { campus } from "./_schema.js";

/**
 * Which activities are exams (F58). Everything else about one is an
 * activity's: its run's `due_at` is when the exam starts.
 *
 * tic-registry's activity (F52), so no foreign key, as in `run_grading`.
 */
export const exam = campus.table("exam", {
  activityId: integer("activity_id").primaryKey(),
});
