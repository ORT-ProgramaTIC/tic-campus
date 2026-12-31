import { index, integer, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { campus } from "./_schema.js";
import { directorySubjectTable } from "./directory.js";
import { upload } from "./upload.js";

/**
 * A card in a subject's Material: a link to something outside campus. Kept
 * like the program's units: a list per school year, in the teacher's order,
 * shown by every offering of that year.
 */
export const material = campus.table(
  "material",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    subjectId: integer("subject_id")
      .notNull()
      .references(() => directorySubjectTable.id),
    /** The directory's school year, as offerings carry it. */
    year: integer("year").notNull(),
    /** One of `MATERIAL_TYPES`, checked in the api. */
    type: text("type").notNull(),
    title: text("title").notNull(),
    description: text("description").notNull(),
    /** `http:` or `https:` only: it is an `href` on every student's screen. */
    url: text("url").notNull(),
    imageId: uuid("image_id").references(() => upload.id),
    position: integer("position").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("material_subject_year_position_idx").on(
      t.subjectId,
      t.year,
      t.position,
    ),
  ],
);
