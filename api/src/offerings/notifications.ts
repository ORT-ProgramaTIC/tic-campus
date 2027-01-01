import {
  and,
  arrayContains,
  eq,
  gt,
  isNotNull,
  isNull,
  lte,
  sql,
  type AnyColumn,
} from "drizzle-orm";
import type { Db } from "../db/client.js";
import { article } from "../db/schema/article.js";
import { bellSeen } from "../db/schema/bell-seen.js";
import {
  directoryActivity,
  directoryActivityRun,
  directoryEnrollment,
} from "../db/schema/directory.js";
import { offeringHome } from "../db/schema/offering-home.js";
import { exam, examStudents } from "../db/schema/exam.js";
import { runGrading } from "../db/schema/run-grading.js";
import { runResult } from "../db/schema/run-result.js";
import { runRevision } from "../db/schema/run-revision.js";
import { ApiError } from "../middleware/errors.js";
import type { Actor } from "./access.js";
import { listAnnouncements } from "./announcements.js";

/**
 * The bell (F30): what happened lately to whoever asks.
 *
 * Derived on read, never written by a trigger: each kind is a fact another
 * table already holds with its instant. So what is scheduled for Friday rings
 * on Friday with no job, and who changes course stops getting the old one's.
 */

/** How far back it looks. */
export const WINDOW_DAYS = 30;
/** What one read hands back. `unread` counts the whole window. */
export const MAX_ITEMS = 50;

export interface Notification {
  kind: "announcement" | "activity" | "exam" | "marks" | "revision";
  /** With `kind`, unique. */
  id: string;
  at: Date;
  title: string;
  read: boolean;
  /** Null for an announcement, which can be for several. */
  offeringId: number | null;
  /** An activity's instructions, in that offering's Home. */
  slug: string | null;
}

export interface Bell {
  /** What seeing this very list is told with. */
  asOf: Date;
  unread: number;
  items: Notification[];
}

export async function myNotifications(
  db: Db,
  actor: Actor,
  now = new Date(),
): Promise<Bell> {
  const { userId } = actor;
  const since = new Date(now.getTime() - WINDOW_DAYS * 86_400_000);
  const inWindow = (at: AnyColumn) => and(lte(at, now), gt(at, since));
  const common = {
    title: directoryActivity.title,
    offeringId: directoryActivityRun.offeringId,
  };
  const activity = and(
    eq(directoryActivity.id, directoryActivityRun.activityId),
    isNull(directoryActivity.archivedAt),
  );
  const home = and(
    eq(offeringHome.offeringId, directoryActivityRun.offeringId),
    isNull(offeringHome.archivedAt),
  );
  // An `exists`, since the view has a row per way somebody is enrolled.
  const mine = and(
    lte(directoryActivityRun.publishedAt, now),
    sql`exists (
      select 1 from ${directoryEnrollment}
      where ${directoryEnrollment.studentId} = ${userId}
        and ${directoryEnrollment.offeringId} = ${directoryActivityRun.offeringId})`,
  );
  // Where students see their marks at all (F55).
  const marks = sql`'marks' = any(${offeringHome.sections})`;

  const [announcements, activities, results, revisions, [seen]] =
    await Promise.all([
      // As anybody else: an admin is not told of every course's.
      listAnnouncements(db, { ...actor, isAdmin: false }),
      db
        .select({
          ...common,
          id: sql<string>`${directoryActivityRun.id}::text`,
          at: directoryActivityRun.publishedAt,
          slug: article.slug,
          exam: exam.activityId,
        })
        .from(directoryActivityRun)
        .leftJoin(exam, eq(exam.activityId, directoryActivityRun.activityId))
        .innerJoin(directoryActivity, activity)
        .innerJoin(offeringHome, home)
        // Without its instructions there is no page to open.
        .innerJoin(
          article,
          and(
            eq(article.activityId, directoryActivity.id),
            isNull(article.archivedAt),
            isNotNull(article.publishedVersionId),
          ),
        )
        .where(
          and(
            inWindow(directoryActivityRun.publishedAt),
            mine,
            // A recuperatorio that others sit.
            sql`not exists (
              select 1 from ${examStudents}
              where ${examStudents.runId} = ${directoryActivityRun.id}
                and not ${userId} = any(${examStudents.students}))`,
          ),
        ),
      db
        .select({
          ...common,
          id: sql<string>`${runGrading.runId}::text`,
          at: runGrading.resultsPublishedAt,
        })
        .from(runGrading)
        .innerJoin(
          directoryActivityRun,
          eq(directoryActivityRun.id, runGrading.runId),
        )
        .innerJoin(directoryActivity, activity)
        .innerJoin(offeringHome, home)
        .where(
          and(
            inWindow(runGrading.resultsPublishedAt),
            mine,
            marks,
            sql`exists (
              select 1 from ${runResult}
              where ${runResult.runId} = ${runGrading.runId}
                and ${runResult.studentId} = ${userId})`,
          ),
        ),
      db
        .select({ ...common, id: runRevision.id, at: runRevision.answeredAt })
        .from(runRevision)
        .innerJoin(
          directoryActivityRun,
          eq(directoryActivityRun.id, runRevision.runId),
        )
        .innerJoin(directoryActivity, activity)
        .innerJoin(offeringHome, home)
        .where(
          and(
            inWindow(runRevision.answeredAt),
            mine,
            marks,
            arrayContains(runRevision.students, [userId]),
          ),
        ),
      db
        .select({ at: bellSeen.seenAt })
        .from(bellSeen)
        .where(eq(bellSeen.userId, userId)),
    ]);

  const items = [
    ...announcements
      // Not an admin here, so what can be edited is one's own.
      .filter((one) => !one.canEdit && one.createdAt > since)
      .filter((one) => one.createdAt <= now)
      .map((one) => ({
        kind: "announcement" as const,
        id: one.id,
        at: one.createdAt,
        title: one.title,
        offeringId: null,
        slug: null,
      })),
    ...activities.map(({ exam, ...one }) => ({
      ...one,
      kind: exam === null ? ("activity" as const) : ("exam" as const),
    })),
    ...results.map((one) => ({ ...one, kind: "marks" as const, slug: null })),
    ...revisions.map((one) => ({
      ...one,
      kind: "revision" as const,
      slug: null,
    })),
  ]
    // `inWindow` leaves no null.
    .map((one) => ({ ...one, at: one.at!, read: !!seen && one.at! <= seen.at }))
    .sort((a, b) => b.at.getTime() - a.at.getTime());
  return {
    asOf: now,
    unread: items.filter((one) => !one.read).length,
    items: items.slice(0, MAX_ITEMS),
  };
}

/** They saw it as it was at `until`, the `asOf` it came with: what arrived
 *  between that and opening it stays unread. */
export async function markSeen(
  db: Db,
  userId: number,
  until: Date,
): Promise<void> {
  await db
    .insert(bellSeen)
    .values({ userId, seenAt: until })
    .onConflictDoUpdate({
      target: bellSeen.userId,
      // Two tabs, and the older one last.
      set: { seenAt: sql`greatest(${bellSeen.seenAt}, excluded.seen_at)` },
    });
}

export function checkSeen(raw: unknown, now = new Date()): Date {
  const { until } = (raw ?? {}) as Record<string, unknown>;
  const at = new Date(typeof until === "string" ? until : NaN);
  if (Number.isNaN(at.getTime())) {
    throw new ApiError(400, "invalid_body", "La fecha no es válida.");
  }
  // A later one would hide what has not happened yet.
  return at > now ? now : at;
}
