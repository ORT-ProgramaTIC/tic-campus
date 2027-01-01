import { boolean, primaryKey, uuid } from "drizzle-orm/pg-core";
import { campus } from "./_schema.js";
import { article } from "./article.js";
import { offeringHome } from "./offering-home.js";

/**
 * What a teacher marked an article as in one course: `nuevo`, which also opens
 * its unit there, and `opcional`. No row is neither.
 *
 * Not on `offering_article`, because an activity's instructions have no row
 * there: their courses are tic-registry's runs (F52).
 */
export const articleFlag = campus.table(
  "article_flag",
  {
    offeringHomeId: uuid("offering_home_id")
      .notNull()
      .references(() => offeringHome.id),
    articleId: uuid("article_id")
      .notNull()
      .references(() => article.id),
    isNew: boolean("is_new").notNull().default(false),
    optional: boolean("optional").notNull().default(false),
  },
  (t) => [primaryKey({ columns: [t.offeringHomeId, t.articleId] })],
);
