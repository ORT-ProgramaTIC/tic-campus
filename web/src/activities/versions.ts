import type { Activity, ActivityRun, RunStudent } from "../api/types.ts";

/** What every version of one activity shares: the first one's id. */
export const familyOf = (activity: Activity) =>
  activity.version_of ?? activity.id;

export const VIEWS = ["actuales", "anteriores", "archivadas"] as const;
export type View = (typeof VIEWS)[number];

/** Which list a version is in. One that no course runs yet is this year's. */
export function viewOf(activity: Activity, thisYear: Set<number>): View {
  if (activity.archived_at) return "archivadas";
  return activity.runs.length === 0 ||
    activity.runs.some((run) => thisYear.has(run.offering_id))
    ? "actuales"
    : "anteriores";
}

export interface Family {
  id: number;
  title: string;
  /** Newest first. */
  versions: Activity[];
}

/** Versions together, under the newest one's title, in title order. */
export function families(activities: Activity[]): Family[] {
  const byId = new Map<number, Activity[]>();
  for (const one of activities) {
    const id = familyOf(one);
    byId.set(id, [...(byId.get(id) ?? []), one]);
  }
  return [...byId]
    .map(([id, versions]) => {
      versions.sort((a, b) => b.id - a.id);
      return { id, title: versions[0].title, versions };
    })
    .sort((a, b) => a.title.localeCompare(b.title, "es", { numeric: true }));
}

/** `Pérez, Ana`: how a roster reads, in the order the api sends it. */
export const surnameFirst = (one: Pick<RunStudent, "name" | "surname">) =>
  [one.surname, one.name].filter(Boolean).join(", ") || "—";

export function stateOf(run: ActivityRun, now: Date): string {
  if (run.ended_at) return "Terminada";
  if (!run.published_at) return "Oculta";
  return new Date(run.published_at) > now ? "Programada" : "Publicada";
}

/** The same for an exam, which in Spanish is a he. */
export const examState = (state: string) => state.replace(/a$/, "o");

const dashed = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

/**
 * The start of an activity's repo names: its title, or the earlier version's
 * with this version's name in place of its own (`tp1-2026` → `tp1-2027`).
 * Numbered when the subject already has it. tic-registry wants a letter first.
 */
export function suggestSlug(
  title: string,
  version: string,
  from: Pick<Activity, "slug" | "version"> | null,
  used: Set<string>,
): string {
  let base = dashed(title).replace(/^[^a-z]+/, "") || "actividad";
  if (from) {
    const old = `-${dashed(from.version)}`;
    const root = from.slug.endsWith(old)
      ? from.slug.slice(0, -old.length)
      : from.slug;
    base = [root, dashed(version)].filter(Boolean).join("-");
  }
  let slug = base;
  for (let n = 2; used.has(slug); n++) slug = `${base}-${n}`;
  return slug;
}
