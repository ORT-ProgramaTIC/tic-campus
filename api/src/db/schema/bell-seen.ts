import { integer, timestamp } from "drizzle-orm/pg-core";
import { campus } from "./_schema.js";
import { directoryUserTable } from "./directory.js";

/** Until when somebody has seen their bell (F30): what came later is unread.
 *  What it shows is derived on read, in `offerings/notifications.ts`. */
export const bellSeen = campus.table("bell_seen", {
  userId: integer("user_id")
    .primaryKey()
    .references(() => directoryUserTable.id),
  seenAt: timestamp("seen_at", { withTimezone: true }).notNull(),
});
