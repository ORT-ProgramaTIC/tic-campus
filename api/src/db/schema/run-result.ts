import {
  boolean,
  index,
  integer,
  numeric,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { campus } from "./_schema.js";
import { directoryUserTable } from "./directory.js";

/**
 * What a student got in one course's activity (F55), and the comment on it.
 *
 * Append-only like `result` (F41): the current one is the pair's newest row,
 * and the rest say who had set what. `runId` is tic-registry's, as in
 * `run_grading`.
 */
export const runResult = campus.table(
  "run_result",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    runId: integer("run_id").notNull(),
    studentId: integer("student_id")
      .notNull()
      .references(() => directoryUserTable.id),
    /** 1 to 10, or 1 done and 0 not done. Null is a comment with no mark yet,
     *  or a mark taken back. */
    value: numeric("value", { precision: 4, scale: 2, mode: "number" }),
    /** Did not sit the exam (F58): a 1, and no value in a recuperatorio, so
     *  what it covers stands. */
    absent: boolean("absent").notNull().default(false),
    feedback: text("feedback").notNull(),
    recordedBy: integer("recorded_by")
      .notNull()
      .references(() => directoryUserTable.id),
    recordedAt: timestamp("recorded_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("run_result_run_student_idx").on(
      t.runId,
      t.studentId,
      t.recordedAt.desc(),
    ),
  ],
);
