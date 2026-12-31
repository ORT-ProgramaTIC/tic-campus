import { desc, eq, sql } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { announcement } from "../db/schema/announcement.js";
import {
  directoryEnrollment,
  directoryOffering,
  directoryTeacherOffering,
  directoryUser,
} from "../db/schema/directory.js";
import { ApiError } from "../middleware/errors.js";
import type { Actor } from "./access.js";
import { manageableHome } from "./content.js";
import { isDate } from "./presentations.js";

/** Announcements (F56). Unlike the material they are not public: only who they
 *  are for reads them, since they name students and rooms. */

export interface Announcement {
  id: string;
  title: string;
  body: string;
  /** Null is the whole school. */
  offerings: number[] | null;
  endsOn: string | null;
  createdAt: Date;
  author: string;
  /** Its last day went by. Only who can edit it still gets it. */
  ended: boolean;
  canEdit: boolean;
}

/**
 * The caller's, the newest first: the school's, and those of this year's
 * courses they teach or study in. An admin gets every course's.
 */
export async function listAnnouncements(
  db: Db,
  actor: Actor,
): Promise<Announcement[]> {
  const mine = actor.isAdmin
    ? sql`true`
    : sql`(exists (
          select 1 from ${directoryTeacherOffering}
          where ${directoryTeacherOffering.offeringId} = ${directoryOffering.id}
            and ${directoryTeacherOffering.teacherId} = ${actor.userId})
        or exists (
          select 1 from ${directoryEnrollment}
          where ${directoryEnrollment.offeringId} = ${directoryOffering.id}
            and ${directoryEnrollment.studentId} = ${actor.userId}))`;
  const rows = await db
    .select({
      id: announcement.id,
      title: announcement.title,
      body: announcement.body,
      offerings: announcement.offerings,
      endsOn: announcement.endsOn,
      createdAt: announcement.createdAt,
      authorId: announcement.authorId,
      name: directoryUser.name,
      surname: directoryUser.surname,
      ended: sql<boolean>`coalesce(${announcement.endsOn} <
        (now() at time zone 'America/Argentina/Buenos_Aires')::date, false)`,
    })
    .from(announcement)
    .innerJoin(directoryUser, eq(directoryUser.id, announcement.authorId))
    .where(
      sql`${announcement.offerings} is null or exists (
        select 1 from ${directoryOffering}
        where ${directoryOffering.id} = any(${announcement.offerings})
          and ${directoryOffering.isCurrent}
          and ${mine})`,
    )
    .orderBy(desc(announcement.createdAt), desc(announcement.id));
  return rows
    .map(({ authorId, name, surname, ...row }) => ({
      ...row,
      author: [name, surname].filter(Boolean).join(" "),
      canEdit: actor.isAdmin || authorId === actor.userId,
    }))
    .filter((one) => !one.ended || one.canEdit);
}

export type AnnouncementInput = Pick<
  Announcement,
  "title" | "body" | "offerings" | "endsOn"
>;

export function checkAnnouncement(raw: unknown): AnnouncementInput {
  const { title, body, offerings, endsOn } = (raw ?? {}) as Record<
    string,
    unknown
  >;
  const text = (value: unknown, max: number, name: string) => {
    if (typeof value !== "string" || !value.trim() || value.length > max) {
      throw invalid(`${name} es obligatorio, de hasta ${max} letras.`);
    }
    return value.trim();
  };
  if (
    offerings !== null &&
    (!Array.isArray(offerings) ||
      offerings.length === 0 ||
      offerings.length > 100 ||
      !offerings.every((one) => Number.isInteger(one) && one > 0))
  ) {
    throw invalid("Elegí al menos un curso.");
  }
  if (endsOn !== null && (typeof endsOn !== "string" || !isDate(endsOn))) {
    throw invalid("La fecha no es válida.");
  }
  return {
    title: text(title, 200, "El título"),
    body: text(body, 2000, "El texto"),
    offerings: offerings && [...new Set(offerings as number[])],
    endsOn,
  };
}

/** A new one, or with an `id` that one changed; its date stays, so changing it
 *  does not make it news again. */
export async function saveAnnouncement(
  db: Db,
  actor: Actor,
  id: string | null,
  input: AnnouncementInput,
): Promise<void> {
  if (id) await mustEdit(db, actor, id);
  if (input.offerings === null) {
    if (!actor.isAdmin) {
      throw forbidden("A toda la escuela le avisa un admin.");
    }
  } else {
    for (const offeringId of input.offerings) {
      const home = await manageableHome(db, offeringId, actor);
      if (!home.isCurrent) throw invalid("Ese curso es de otro año.");
    }
  }
  if (id) {
    await db.update(announcement).set(input).where(eq(announcement.id, id));
  } else {
    await db.insert(announcement).values({ ...input, authorId: actor.userId });
  }
}

export async function deleteAnnouncement(
  db: Db,
  actor: Actor,
  id: string,
): Promise<void> {
  await mustEdit(db, actor, id);
  await db.delete(announcement).where(eq(announcement.id, id));
}

/** Whoever wrote it, or an admin. */
async function mustEdit(db: Db, actor: Actor, id: string): Promise<void> {
  const [found] = await db
    .select({ authorId: announcement.authorId })
    .from(announcement)
    .where(eq(announcement.id, id));
  if (!found) throw missing();
  if (!actor.isAdmin && found.authorId !== actor.userId) {
    throw forbidden("Lo cambia quien lo escribió.");
  }
}

/** Of an id that is none. */
export const missing = () =>
  new ApiError(404, "not_found", "Ese anuncio no existe.");
const invalid = (message: string) => new ApiError(400, "invalid_body", message);
const forbidden = (message: string) => new ApiError(403, "forbidden", message);
