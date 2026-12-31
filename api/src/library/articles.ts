import { and, desc, eq, isNotNull, isNull, lte, or, sql } from "drizzle-orm";
import type { Db, Tx } from "../db/client.js";
import { article, articleVersion } from "../db/schema/article.js";
import {
  directoryActivity,
  directoryActivityRun,
  directoryUser,
} from "../db/schema/directory.js";
import { articleFlag } from "../db/schema/article-flag.js";
import { offeringArticle } from "../db/schema/offering-article.js";
import { offeringHome } from "../db/schema/offering-home.js";
import { programUnit } from "../db/schema/program-unit.js";
import { upload } from "../db/schema/upload.js";
import { ApiError } from "../middleware/errors.js";
import type { Actor } from "../offerings/access.js";
import { manageableHome, removeUse } from "../offerings/content.js";
import { slugify } from "../offerings/slug.js";
import { isUuid, openYear } from "./program.js";

/**
 * A subject's articles (F8): Markdown, a draft, and every version that was ever
 * saved (F11). Each belongs to a school year, and only the current year's can
 * be written; a new year's is a copy, a version of the old one.
 *
 * **Nothing here parses the Markdown.** `article_version.body` goes in and
 * comes out as the teacher typed it: rendering is the web's (F7, F44).
 */

export interface ArticleSummary {
  id: string;
  slug: string;
  year: number;
  /** What every version of one article shares: the first one's id. */
  family: string;
  /** Whose instructions it is (F52): then the title, the courses and
   *  `archivedAt` are the activity's. */
  activityId: number | null;
  /** These three as last saved, published or not. */
  title: string;
  subtitle: string;
  imageId: string | null;
  unitId: string | null;
  position: number;
  published: boolean;
  /** There is unpublished work: a draft that is not the published version. */
  hasUnpublishedDraft: boolean;
  archivedAt: Date | null;
  /** The offerings that show it, and since when; null is not yet. */
  courses: ({
    offeringId: number;
    publishedAt: Date | null;
    /** tic-registry's, on an activity's: its date is changed there. */
    runId: number | null;
  } & Flags)[];
}

/** What it is marked as in one course. */
export interface Flags {
  isNew: boolean;
  optional: boolean;
}

export interface VersionSummary {
  id: string;
  authorId: number;
  authorName: string | null;
  createdAt: Date;
}

export interface ArticleDetail extends ArticleSummary {
  draft: { id: string; body: string } | null;
  /** Newest first. The bodies are not here — `readVersion` fetches one. */
  versions: VersionSummary[];
}

/** Every article of a subject, any year, archived ones too, in order. */
export async function listLibrary(
  db: Db,
  subjectId: number,
): Promise<ArticleSummary[]> {
  const [rows, uses, runs, flags] = await Promise.all([
    db
      .select(SUMMARY)
      .from(article)
      .leftJoin(articleVersion, eq(articleVersion.id, article.draftVersionId))
      .leftJoin(directoryActivity, eq(directoryActivity.id, article.activityId))
      .where(
        and(
          eq(article.subjectId, subjectId),
          // An activity deleted in tic-registry takes its instructions along.
          or(isNull(article.activityId), isNotNull(directoryActivity.id)),
        ),
      )
      .orderBy(article.position, article.createdAt),
    db
      .select({
        articleId: offeringArticle.articleId,
        offeringId: offeringHome.offeringId,
        publishedAt: offeringArticle.publishedAt,
      })
      .from(offeringArticle)
      .innerJoin(
        offeringHome,
        and(
          eq(offeringHome.id, offeringArticle.offeringHomeId),
          isNull(offeringHome.archivedAt),
        ),
      )
      .innerJoin(
        article,
        and(
          eq(article.id, offeringArticle.articleId),
          eq(article.subjectId, subjectId),
        ),
      )
      .orderBy(offeringHome.offeringId),
    db
      .select({
        articleId: article.id,
        offeringId: directoryActivityRun.offeringId,
        publishedAt: directoryActivityRun.publishedAt,
        runId: directoryActivityRun.id,
      })
      .from(directoryActivityRun)
      .innerJoin(
        article,
        and(
          eq(article.activityId, directoryActivityRun.activityId),
          eq(article.subjectId, subjectId),
        ),
      )
      .orderBy(directoryActivityRun.offeringId),
    db
      .select({
        articleId: articleFlag.articleId,
        offeringId: offeringHome.offeringId,
        isNew: articleFlag.isNew,
        optional: articleFlag.optional,
      })
      .from(articleFlag)
      .innerJoin(
        offeringHome,
        and(
          eq(offeringHome.id, articleFlag.offeringHomeId),
          isNull(offeringHome.archivedAt),
        ),
      )
      .innerJoin(
        article,
        and(
          eq(article.id, articleFlag.articleId),
          eq(article.subjectId, subjectId),
        ),
      ),
  ]);
  return rows.map(
    ({
      versionOf,
      draftTitle,
      activityTitle,
      activityArchivedAt,
      publishedVersionId,
      draftVersionId,
      ...row
    }) => ({
      ...row,
      family: versionOf ?? row.id,
      title: activityTitle ?? draftTitle ?? row.title,
      archivedAt: activityArchivedAt ?? row.archivedAt,
      subtitle: row.subtitle ?? "",
      published: publishedVersionId !== null,
      hasUnpublishedDraft:
        draftVersionId !== null && draftVersionId !== publishedVersionId,
      courses: [...uses.map((use) => ({ ...use, runId: null })), ...runs]
        .filter((use) => use.articleId === row.id)
        .map(({ offeringId, publishedAt, runId }) => {
          const flag = flags.find(
            (one) => one.articleId === row.id && one.offeringId === offeringId,
          );
          return {
            offeringId,
            publishedAt,
            runId,
            isNew: flag?.isNew ?? false,
            optional: flag?.optional ?? false,
          };
        }),
    }),
  );
}

/** One article with its draft and the history to restore from (F11). */
export async function readArticle(
  db: Db,
  subjectId: number,
  id: string,
): Promise<ArticleDetail | null> {
  const found = (await listLibrary(db, subjectId)).find((one) => one.id === id);
  if (!found) return null;

  const [[draft], versions] = await Promise.all([
    db
      .select({ id: articleVersion.id, body: articleVersion.body })
      .from(articleVersion)
      .innerJoin(
        article,
        and(eq(article.draftVersionId, articleVersion.id), eq(article.id, id)),
      ),
    // The author's name is a join against `directory."user"`, which is a
    // separate privilege from reading the version itself.
    db
      .select({
        id: articleVersion.id,
        authorId: articleVersion.authorId,
        authorName: AUTHOR,
        createdAt: articleVersion.createdAt,
      })
      .from(articleVersion)
      .leftJoin(directoryUser, eq(directoryUser.id, articleVersion.authorId))
      .where(eq(articleVersion.articleId, id))
      .orderBy(desc(articleVersion.createdAt)),
  ]);
  return { ...found, draft: draft ?? null, versions };
}

/** One body, for reading a revision or restoring it (F11). */
export async function readVersion(
  db: Db,
  subjectId: number,
  id: string,
  versionId: string,
): Promise<{ id: string; body: string; createdAt: Date } | null> {
  const [version] = await db
    .select({
      id: articleVersion.id,
      body: articleVersion.body,
      createdAt: articleVersion.createdAt,
    })
    .from(articleVersion)
    // Scoped to the article, so a version id from another subject's article is
    // a 404 here rather than a way to read across the library.
    .innerJoin(
      article,
      and(
        eq(article.id, articleVersion.articleId),
        eq(article.id, id),
        eq(article.subjectId, subjectId),
      ),
    )
    .where(eq(articleVersion.id, versionId))
    .limit(1);
  return version ?? null;
}

export interface ArticleInput {
  title: string;
  subtitle: string;
  imageId: string | null;
  body: string;
  unitId: string | null;
  /** The draft this edit started from; null when there was none (F12). */
  baseVersionId: string | null;
  /** Move the published pointer onto what is being saved. */
  publish: boolean;
  /** The courses that show it from now on, and since when. */
  courses: ({
    offeringId: number;
    publishedAt: Date | null;
  } & Partial<Flags>)[];
  /** The ones that stop. A course in neither list is left as it is: it may be
   *  one the author does not teach. */
  leave: number[];
  /** Only for a new one: the article it is this year's version of. */
  versionOf: string | null;
}

/**
 * Write an activity's instructions (F52), the first time or again. They are
 * out as soon as they are saved: when a course sees them is its run's date.
 */
export async function saveInstructions(
  db: Db,
  subjectId: number,
  activityId: number,
  actor: Actor,
  input: ArticleInput,
): Promise<{ id: string; draftId: string }> {
  const [[activity], [written]] = await Promise.all([
    db
      .select({ title: directoryActivity.title })
      .from(directoryActivity)
      .where(
        and(
          eq(directoryActivity.id, activityId),
          eq(directoryActivity.subjectId, subjectId),
        ),
      ),
    db
      .select({ id: article.id })
      .from(article)
      .where(eq(article.activityId, activityId)),
  ]);
  if (!activity) {
    throw new ApiError(404, "not_found", "No encontramos esa actividad.");
  }
  return saveArticle(
    db,
    subjectId,
    written?.id ?? null,
    actor,
    {
      ...input,
      title: activity.title,
      publish: true,
      courses: [],
      leave: [],
      versionOf: null,
    },
    activityId,
  );
}

/**
 * Create an article (`id` null) or save one, with its courses, in one
 * transaction: a half-saved panel would publish a text in the wrong course.
 *
 * A save written against a draft somebody has since replaced is refused, naming
 * who moved it (F12). `draftId` is what the next save starts from.
 */
export async function saveArticle(
  db: Db,
  subjectId: number,
  id: string | null,
  actor: Actor,
  input: ArticleInput,
  activityId: number | null = null,
): Promise<{ id: string; draftId: string }> {
  const year = await openYear(db, subjectId);
  await checkParts(db, subjectId, year, input);
  const homeOf = async (offeringId: number) => {
    const home = await manageableHome(db, offeringId, actor);
    if (home.subjectId !== subjectId || home.year !== year) {
      throw new ApiError(
        404,
        "not_found",
        "Ese curso no es de esta materia y este año.",
      );
    }
    return home.homeId;
  };
  const shown = await Promise.all(
    input.courses.map(async ({ offeringId, publishedAt, ...flags }) => ({
      homeId: await homeOf(offeringId),
      publishedAt,
      flags,
    })),
  );
  const left = await Promise.all(input.leave.map(homeOf));

  return db.transaction(async (tx) => {
    const found = id
      ? await lockWritable(tx, subjectId, year, id, activityId)
      : await insertArticle(tx, subjectId, year, input, activityId);
    const [draft] = found.draftVersionId
      ? await tx
          .select()
          .from(articleVersion)
          .where(eq(articleVersion.id, found.draftVersionId))
      : [];
    if ((draft?.id ?? null) !== input.baseVersionId) {
      throw new ApiError(
        409,
        "stale_draft",
        `${await whoMovedIt(tx, found.draftVersionId)} guardó este artículo mientras lo editabas. Copiá lo tuyo y abrilo de nuevo.`,
      );
    }

    const { title, subtitle, imageId, body } = input;
    const same =
      draft?.title === title &&
      draft.subtitle === subtitle &&
      draft.imageId === imageId &&
      draft.body === body;
    const versionId = same
      ? draft.id
      : (
          await tx
            .insert(articleVersion)
            .values({
              articleId: found.id,
              title,
              subtitle,
              imageId,
              body,
              authorId: actor.userId,
            })
            .returning({ id: articleVersion.id })
        )[0]!.id;
    await tx
      .update(article)
      .set({
        programUnitId: input.unitId,
        draftVersionId: versionId,
        ...(input.publish ? { publishedVersionId: versionId } : {}),
        ...(input.publish || !found.publishedVersionId ? { title } : {}),
      })
      .where(eq(article.id, found.id));

    for (const { homeId, publishedAt, flags } of shown) {
      await tx
        .insert(offeringArticle)
        .values({ offeringHomeId: homeId, articleId: found.id, publishedAt })
        .onConflictDoUpdate({
          target: [offeringArticle.offeringHomeId, offeringArticle.articleId],
          set: { publishedAt },
        });
      await setFlags(tx, homeId, found.id, flags);
    }
    for (const homeId of left) await removeUse(tx, homeId, found.id);
    return { id: found.id, draftId: versionId };
  });
}

/** Marks not named keep their value. */
async function setFlags(
  tx: Tx,
  offeringHomeId: string,
  articleId: string,
  flags: Partial<Flags>,
): Promise<void> {
  if (Object.keys(flags).length === 0) return;
  await tx
    .insert(articleFlag)
    .values({ offeringHomeId, articleId, ...flags })
    .onConflictDoUpdate({
      target: [articleFlag.offeringHomeId, articleFlag.articleId],
      set: flags,
    });
}

/** The unit, the image and the earlier version come from the body. */
async function checkParts(
  db: Db,
  subjectId: number,
  year: number,
  { unitId, imageId }: ArticleInput,
): Promise<void> {
  if (unitId) {
    const [unit] = await db
      .select({ one: programUnit.id })
      .from(programUnit)
      .where(
        and(
          eq(programUnit.id, unitId),
          eq(programUnit.subjectId, subjectId),
          eq(programUnit.year, year),
        ),
      );
    if (!unit) {
      throw new ApiError(
        404,
        "not_found",
        "Esa unidad no es del programa de este año.",
      );
    }
  }
  if (imageId) {
    const [image] = await db
      .select({ one: upload.id })
      .from(upload)
      .where(and(eq(upload.id, imageId), eq(upload.subjectId, subjectId)));
    if (!image) {
      throw new ApiError(404, "not_found", "Esa imagen no es de esta materia.");
    }
  }
}

/** The row, locked so that two saves at once cannot both pass F12's check. */
async function lockWritable(
  tx: Tx,
  subjectId: number,
  year: number,
  id: string,
  activityId: number | null,
) {
  const [found] = await tx
    .select()
    .from(article)
    .where(
      and(
        eq(article.id, id),
        eq(article.subjectId, subjectId),
        isNull(article.archivedAt),
        // An activity's is written only through `saveInstructions`.
        activityId === null
          ? isNull(article.activityId)
          : eq(article.activityId, activityId),
      ),
    )
    .for("update");
  if (!found) throw notFound();
  if (found.year !== year) {
    throw new ApiError(
      409,
      "past_year",
      "Los artículos de años anteriores no se cambian.",
    );
  }
  return found;
}

/** Last in the year, at a slug of its own: its title's, numbered if taken. */
async function insertArticle(
  tx: Tx,
  subjectId: number,
  year: number,
  { title, versionOf }: ArticleInput,
  activityId: number | null,
) {
  let family: string | null = null;
  let base = slugify(title).slice(0, 70) || "articulo";
  if (versionOf) {
    const [from] = await tx
      .select()
      .from(article)
      .where(and(eq(article.id, versionOf), eq(article.subjectId, subjectId)));
    if (!from) throw notFound();
    family = from.versionOf ?? from.id;
    base = from.slug;
    const [again] = await tx
      .select({ one: article.id })
      .from(article)
      .where(
        and(
          sql`coalesce(${article.versionOf}, ${article.id}) = ${family}`,
          eq(article.year, year),
        ),
      );
    if (again) {
      throw new ApiError(
        409,
        "version_exists",
        `Este artículo ya tiene su versión ${year}.`,
      );
    }
  }
  for (let n = 1; ; n++) {
    const [made] = await tx
      .insert(article)
      .values({
        subjectId,
        year,
        versionOf: family,
        activityId,
        slug: n === 1 ? base : `${base}-${n}`,
        title,
        position: sql`(select coalesce(max(position), -1) + 1 from ${article}
          where subject_id = ${subjectId} and year = ${year})`,
      })
      .onConflictDoNothing({
        target: [article.subjectId, article.year, article.slug],
      })
      .returning();
    if (made) return made;
  }
}

/** What changes in one course from the list, without opening the editor. */
export interface CourseChange extends Partial<Flags> {
  /** Null takes it back to staff only. */
  publishedAt?: Date | null;
}

/**
 * Mark an article, or an activity's instructions, in one course, or set since
 * when the course sees an article.
 *
 * Giving a date to a text never published publishes it, since a date alone
 * would show nothing. Changes saved on top of a published one stay a draft.
 */
export async function changeCourse(
  db: Db,
  subjectId: number,
  id: string,
  offeringId: number,
  actor: Actor,
  { publishedAt, ...flags }: CourseChange,
): Promise<void> {
  const home = await manageableHome(db, offeringId, actor);
  const [found] = await db
    .select({ activityId: article.activityId })
    .from(article)
    .where(
      and(
        eq(article.id, id),
        eq(article.subjectId, subjectId),
        eq(article.year, home.year),
        isNull(article.archivedAt),
      ),
    );
  if (!found || home.subjectId !== subjectId || !home.isCurrent) {
    throw notFound();
  }
  if (publishedAt !== undefined && found.activityId !== null) {
    throw invalid("La fecha de una actividad se cambia en la actividad.");
  }
  await db.transaction(async (tx) => {
    await setFlags(tx, home.homeId, id, flags);
    if (publishedAt === undefined) return;
    if (publishedAt) {
      const first = await tx
        .update(article)
        .set({ publishedVersionId: article.draftVersionId })
        .where(and(eq(article.id, id), isNull(article.publishedVersionId)))
        .returning({ id: article.id });
      // A date of another course that went by while there was nothing to see
      // must not show it there now.
      if (first.length > 0) {
        await tx
          .update(offeringArticle)
          .set({ publishedAt: null })
          .where(
            and(
              eq(offeringArticle.articleId, id),
              lte(offeringArticle.publishedAt, sql`now()`),
            ),
          );
      }
    }
    const changed = await tx
      .update(offeringArticle)
      .set({ publishedAt })
      .where(
        and(
          eq(offeringArticle.articleId, id),
          eq(offeringArticle.offeringHomeId, home.homeId),
        ),
      )
      .returning({ id: offeringArticle.id });
    if (changed.length === 0) throw notFound();
  });
}

export function checkCourse(raw: unknown): CourseChange {
  const body = (raw ?? {}) as Record<string, unknown>;
  const change: CourseChange = flagsFrom(raw);
  if (body.publishedAt !== undefined)
    change.publishedAt = dateFrom(body.publishedAt);
  if (Object.keys(change).length === 0)
    throw invalid("No hay nada que cambiar.");
  return change;
}

/** Put this year's articles in the order of `ids`; one left out stays put. */
export async function orderArticles(
  db: Db,
  subjectId: number,
  ids: string[],
): Promise<void> {
  const year = await openYear(db, subjectId);
  await db.transaction(async (tx) => {
    for (const [position, id] of ids.entries()) {
      await tx
        .update(article)
        .set({ position })
        .where(
          and(
            eq(article.id, id),
            eq(article.subjectId, subjectId),
            eq(article.year, year),
          ),
        );
    }
  });
}

/**
 * Retire an article of this year (F36), or bring it back. Offerings keep their
 * `offering_article` rows; the public reads filter `archivedAt`, so it stops
 * being served without a teacher losing where they had filed it.
 */
export async function setArchived(
  db: Db,
  subjectId: number,
  id: string,
  archived: boolean,
): Promise<void> {
  const year = await openYear(db, subjectId);
  const changed = await db
    .update(article)
    .set({ archivedAt: archived ? sql`now()` : null })
    .where(
      and(
        eq(article.id, id),
        eq(article.subjectId, subjectId),
        eq(article.year, year),
        isNull(article.activityId),
        archived ? isNull(article.archivedAt) : isNotNull(article.archivedAt),
      ),
    )
    .returning({ id: article.id });
  if (changed.length === 0) throw notFound();
}

/** A body is client-supplied: the shape, not whose the ids are. */
export function checkArticle(raw: unknown): ArticleInput {
  const body = (raw ?? {}) as Record<string, unknown>;
  const text = (field: string, max: number) => {
    const value = body[field] ?? "";
    if (typeof value !== "string" || value.length > max) {
      throw invalid(`\`${field}\` es un texto de hasta ${max} letras.`);
    }
    return value;
  };
  const uuid = (field: string) => {
    const value = body[field] ?? null;
    if (value !== null && !isUuid(value)) {
      throw invalid(`\`${field}\` no es válido.`);
    }
    return value;
  };
  const list = (field: string): unknown[] => {
    const value = body[field] ?? [];
    if (!Array.isArray(value) || value.length > 100) {
      throw invalid(`\`${field}\` es una lista de hasta 100 cursos.`);
    }
    return value;
  };
  const course = (value: unknown) => {
    if (!Number.isInteger(value)) throw invalid("Ese curso no es válido.");
    return value as number;
  };

  const title = text("title", 200).trim();
  if (!title) throw invalid("Falta el título.");
  return {
    title,
    subtitle: text("subtitle", 300).trim(),
    imageId: uuid("imageId"),
    // Under the JSON parser's 1 MB, which would refuse it with no reason.
    body: text("body", 500_000),
    unitId: uuid("unitId"),
    baseVersionId: uuid("baseVersionId"),
    publish: body.publish === true,
    courses: list("courses").map((one) => {
      const { offeringId, publishedAt } = (one ?? {}) as Record<
        string,
        unknown
      >;
      return {
        offeringId: course(offeringId),
        publishedAt: dateFrom(publishedAt),
        ...flagsFrom(one),
      };
    }),
    leave: list("leave").map(course),
    versionOf: uuid("versionOf"),
  };
}

function flagsFrom(raw: unknown): Partial<Flags> {
  const body = (raw ?? {}) as Record<string, unknown>;
  const flags: Partial<Flags> = {};
  for (const key of ["isNew", "optional"] as const) {
    const value = body[key];
    if (value === undefined) continue;
    if (typeof value !== "boolean") {
      throw invalid(`\`${key}\` es verdadero o falso.`);
    }
    flags[key] = value;
  }
  return flags;
}

function dateFrom(value: unknown): Date | null {
  if ((value ?? null) === null) return null;
  const at = typeof value === "string" ? new Date(value) : null;
  if (!at || isNaN(at.getTime()))
    throw invalid("`publishedAt` no es una fecha.");
  return at;
}

const AUTHOR = sql<
  string | null
>`${directoryUser.name} || ' ' || ${directoryUser.surname}`;

const SUMMARY = {
  id: article.id,
  slug: article.slug,
  year: article.year,
  versionOf: article.versionOf,
  activityId: article.activityId,
  activityTitle: directoryActivity.title,
  activityArchivedAt: directoryActivity.archivedAt,
  title: article.title,
  draftTitle: articleVersion.title,
  subtitle: articleVersion.subtitle,
  imageId: articleVersion.imageId,
  unitId: article.programUnitId,
  position: article.position,
  publishedVersionId: article.publishedVersionId,
  draftVersionId: article.draftVersionId,
  archivedAt: article.archivedAt,
};

async function whoMovedIt(tx: Tx, versionId: string | null): Promise<string> {
  if (!versionId) return "Alguien";
  const [author] = await tx
    .select({ name: AUTHOR })
    .from(articleVersion)
    .leftJoin(directoryUser, eq(directoryUser.id, articleVersion.authorId))
    .where(eq(articleVersion.id, versionId));
  return author?.name ?? "Alguien";
}

const invalid = (message: string) => new ApiError(400, "invalid_body", message);

function notFound(): ApiError {
  return new ApiError(404, "not_found", "No encontramos ese artículo.");
}
