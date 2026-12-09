import {
  date,
  integer,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { campus } from "./_schema.js";
import { directoryOfferingTable, directoryUserTable } from "./directory.js";

/**
 * Intensificación (December and February, 2026's stopgap): an offering's
 * teachers are in on this date and block. Not tied to `offering_home`, because
 * an offering that was never activated in campus still has a December.
 *
 * One row per offering per cell, carrying every teacher there; ámbito and note
 * are the offering's, not each teacher's. The block is the period, 1–6, checked
 * in the api with the rest of the body.
 *
 * shortcut: `teacher_ids` is an array with no FK to `public.user`, checked
 * against the directory on write — fine for a two-month feature; a junction
 * table if it survives into 2027.
 */
export const intensificationSlot = campus.table(
  "intensification_slot",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** A Buenos Aires calendar day, `YYYY-MM-DD` end to end (as on
     *  `presentation_block`). */
    date: date("date", { mode: "string" }).notNull(),
    block: integer("block").notNull(),
    offeringId: integer("offering_id")
      .notNull()
      .references(() => directoryOfferingTable.id),
    teacherIds: integer("teacher_ids").array().notNull(),
    ambito: text("ambito"),
    note: text("note"),
    createdBy: integer("created_by")
      .notNull()
      .references(() => directoryUserTable.id),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    /** An offering is in a cell once: another teacher edits the row. Also the
     *  read's order. */
    uniqueIndex("intensification_slot_date_block_offering_idx").on(
      t.date,
      t.block,
      t.offeringId,
    ),
  ],
);
