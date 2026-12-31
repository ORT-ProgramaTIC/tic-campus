import { date, integer, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { campus } from "./_schema.js";
import { directoryUserTable } from "./directory.js";

/** What a teacher tells their courses, or an admin the whole school (F56). */
export const announcement = campus.table("announcement", {
  id: uuid("id").primaryKey().defaultRandom(),
  authorId: integer("author_id")
    .notNull()
    .references(() => directoryUserTable.id),
  /** The directory's offerings it is for; null is the whole school. */
  offerings: integer("offerings").array(),
  title: text("title").notNull(),
  /** Markdown. */
  body: text("body").notNull(),
  /** The last day it shows, in Buenos Aires; null is until it is deleted. */
  endsOn: date("ends_on"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
