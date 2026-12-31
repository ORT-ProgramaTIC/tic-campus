import { index, integer, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { campus } from "./_schema.js";
import { directorySubjectTable } from "./directory.js";

/**
 * A unit of the subject's program: a title and Markdown contents, in order
 * (F15). A program is a subject's **for one school year**: every offering of
 * that year shows it, and past years keep theirs as it was. A new year starts
 * empty, or as a copy.
 *
 * The same units group the offering's articles (F13), which is why they are
 * typed once here instead of once as a program and again as a table of
 * contents.
 *
 * `position` is a plain integer with no unique constraint, and that is
 * deliberate: reordering a list under `UNIQUE (subject_id, year, position)` needs
 * either a deferred constraint or a shuffle through a free range, and it buys
 * nothing — two units claiming position 3 sort next to each other, which is
 * what a teacher who dragged one there meant.
 */
export const programUnit = campus.table(
  "program_unit",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    subjectId: integer("subject_id")
      .notNull()
      .references(() => directorySubjectTable.id),
    /** The directory's school year, as offerings carry it. */
    year: integer("year").notNull(),
    title: text("title").notNull(),
    contents: text("contents").notNull(),
    position: integer("position").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("program_unit_subject_year_position_idx").on(
      t.subjectId,
      t.year,
      t.position,
    ),
  ],
);
