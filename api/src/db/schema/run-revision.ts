import { index, integer, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { campus } from "./_schema.js";
import { directoryUserTable } from "./directory.js";

/**
 * A student asks for an activity's mark to be looked at again, for their whole
 * team (F55, amending F29), and a teacher answers. Not answered is open, and
 * nobody in an open one can ask again: `fileRevision` sees to it.
 */
export const runRevision = campus.table(
  "run_revision",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** tic-registry's run, as in `run_grading`. */
    runId: integer("run_id").notNull(),
    /** The team as it was then, whoever asked included. */
    students: integer("students").array().notNull(),
    requestedBy: integer("requested_by")
      .notNull()
      .references(() => directoryUserTable.id),
    /** One of `REASONS`, checked in the api. */
    reason: text("reason").notNull(),
    comment: text("comment").notNull(),
    requestedAt: timestamp("requested_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    answer: text("answer"),
    answeredAt: timestamp("answered_at", { withTimezone: true }),
    answeredBy: integer("answered_by").references(() => directoryUserTable.id),
  },
  (t) => [index("run_revision_run_idx").on(t.runId)],
);
