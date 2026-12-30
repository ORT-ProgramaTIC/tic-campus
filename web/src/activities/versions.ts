import type { Activity, ActivityRun } from "../api/types.ts";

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

export function stateOf(run: ActivityRun, now: Date): string {
  if (run.ended_at) return "Terminada";
  if (!run.published_at) return "Borrador";
  return new Date(run.published_at) > now ? "Programada" : "Publicada";
}
