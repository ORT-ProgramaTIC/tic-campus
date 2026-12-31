import { boolean, integer, text, timestamp } from "drizzle-orm/pg-core";
import { campus } from "./_schema.js";

/**
 * How an activity is marked in one course (F55). No row is not marked.
 *
 * `runId` is tic-registry's run (F52), so it has no foreign key: campus only
 * sees it through a view. A deleted run's row is never read again.
 */
export const runGrading = campus.table("run_grading", {
  runId: integer("run_id").primaryKey(),
  /** One of `GRADING_TYPES`, checked in the api. */
  type: text("type").notNull(),
  /** Only a `done` one can be: not doing it caps the year's mark. */
  compulsory: boolean("compulsory").notNull(),
  /** Whether students can ask for a revision, and until when; null is always. */
  revisions: boolean("revisions").notNull().default(false),
  revisionsUntil: timestamp("revisions_until", { withTimezone: true }),
  /** Since when students see its marks; null is not yet. */
  resultsPublishedAt: timestamp("results_published_at", { withTimezone: true }),
});
