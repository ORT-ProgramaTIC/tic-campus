import {
  index,
  integer,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { campus } from "./_schema.js";
import { directorySubjectTable, directoryUserTable } from "./directory.js";
import { programUnit } from "./program-unit.js";
import { upload } from "./upload.js";

/**
 * **Two tables in one file, because they reference each other.** `article`
 * points at the version it publishes and the version it is being drafted as;
 * `article_version` points back at the article it is a version of. Split across
 * two modules that is a circular import; here it is a forward reference, which
 * is what the `(): AnyPgColumn` annotation below spells. The generated SQL is
 * unaffected either way — drizzle-kit emits foreign keys as their own
 * `ALTER TABLE` statements after every `CREATE TABLE`.
 */

/**
 * An article: Markdown belonging to a **subject and a school year**, not to a
 * course (F8). An offering of that year *uses* it. The next year's is another
 * row, a version of this one (`versionOf`), so a past year keeps what it was
 * taught with.
 *
 * `publishedVersionId` and `draftVersionId` are both nullable and both point at
 * `article_version` (F11): an article with a draft and no published version has
 * never been published, and one whose draft is its published version has no
 * unsaved work.
 *
 * Retirement is `archivedAt` rather than a status column (F36), so *when*
 * something was retired survives.
 */
export const article = campus.table(
  "article",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    subjectId: integer("subject_id")
      .notNull()
      .references(() => directorySubjectTable.id),
    year: integer("year").notNull(),
    /** The first year's article, on every later version of it. */
    versionOf: uuid("version_of").references((): AnyPgColumn => article.id),
    /** Set on an activity's instructions (F52): `directory.activity.id`. Its
     *  title, courses and dates are tic-registry's. No foreign key, which would
     *  keep tic-registry from deleting an activity nobody accepted. */
    activityId: integer("activity_id").unique(),
    /** Null is "no unit yet". */
    programUnitId: uuid("program_unit_id").references(() => programUnit.id),
    /** Within the subject's year; no unique, as in `program_unit`. */
    position: integer("position").notNull().default(0),
    /** Stable, and what a URL carries, which has the subject and the year too. */
    slug: text("slug").notNull(),
    /** The published version's, or the draft's until there is one. */
    title: text("title").notNull(),
    publishedVersionId: uuid("published_version_id").references(
      (): AnyPgColumn => articleVersion.id,
    ),
    draftVersionId: uuid("draft_version_id").references(
      (): AnyPgColumn => articleVersion.id,
    ),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("article_subject_year_slug_idx").on(
      t.subjectId,
      t.year,
      t.slug,
    ),
  ],
);

/**
 * One saved text, with what heads it. Every publish keeps one, and any of them can be restored as
 * the new draft (F11) — which is also the answer to *"who changed this, and
 * when"* for content, the question F41's audit log answers for grades.
 *
 * `authorId` points at `public."user"` and is **not** nullable: tic-auth never
 * deletes a user, it deactivates one, so the row this points at outlives the
 * person's account. Reading the author's name is a separate privilege and a
 * separate query, against `directory."user"`.
 */
export const articleVersion = campus.table(
  "article_version",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    articleId: uuid("article_id")
      .notNull()
      .references(() => article.id),
    title: text("title").notNull(),
    subtitle: text("subtitle").notNull().default(""),
    imageId: uuid("image_id").references(() => upload.id),
    /** Markdown source, directives and all (F7). Plain text on purpose:
     *  diffable, exportable, and readable in a SQL console. */
    body: text("body").notNull(),
    authorId: integer("author_id")
      .notNull()
      .references(() => directoryUserTable.id),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("article_version_article_created_idx").on(t.articleId, t.createdAt),
  ],
);
