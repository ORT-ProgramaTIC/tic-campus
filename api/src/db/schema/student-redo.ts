import {
  index,
  integer,
  numeric,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { campus } from "./_schema.js";
import { directoryUserTable } from "./directory.js";
import { offeringHome } from "./offering-home.js";

/**
 * A recuperatorio (F55): one student's, with a mark that replaces what they
 * got in each activity it covers. Of two over the same one, the newest counts.
 */
export const studentRedo = campus.table(
  "student_redo",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    offeringHomeId: uuid("offering_home_id")
      .notNull()
      .references(() => offeringHome.id),
    studentId: integer("student_id")
      .notNull()
      .references(() => directoryUserTable.id),
    title: text("title").notNull(),
    value: numeric("value", {
      precision: 4,
      scale: 2,
      mode: "number",
    }).notNull(),
    feedback: text("feedback").notNull(),
    /** tic-registry's runs, as in `run_grading`. */
    covers: integer("covers").array().notNull(),
    recordedBy: integer("recorded_by")
      .notNull()
      .references(() => directoryUserTable.id),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("student_redo_home_idx").on(t.offeringHomeId)],
);
