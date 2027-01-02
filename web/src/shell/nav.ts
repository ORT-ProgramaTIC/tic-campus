import type { ReactNode } from "react";
import { useMatches, type Params } from "react-router";
import type { Me } from "../api/types.ts";

/**
 * The shell's contract with the areas (`navigation-shell.md`). Each area's
 * layout route says, in its `handle`, which header item it lights and what
 * its local nav holds; the shell reads the deepest match and draws both. The
 * tabs and the mobile drawer come from the same `Local`, so they cannot
 * disagree.
 */

export type Area =
  "inicio" | "materias" | "horario" | "proyecto" | "dashboard" | "comisiones";

export interface Link {
  label: string;
  to: string;
  /** After a tab's label. */
  badge?: ReactNode;
}

export interface Local {
  /** The title above the tabs; a menu when it has options. */
  switcher: { label: string; options: Link[] };
  /** Beside the title. */
  courses?: (Link & { current: boolean })[];
  /** At the title's other end. */
  action?: ReactNode;
  tabs: Link[];
}

export interface Handle {
  area?: Area;
  local?: (data: unknown, params: Params) => Local;
}

export function useShell(): { area?: Area; local?: Local } {
  const matches = useMatches();
  let area: Area | undefined;
  let local: Local | undefined;
  for (const match of matches) {
    const handle = match.handle as Handle | undefined;
    if (handle?.area) area = handle.area;
    if (handle?.local) local = handle.local(match.loaderData, match.params);
  }
  return { area, local };
}

export const isAdmin = (me: Me["me"]) => me.roles.includes("admin");

/** Dashboard is staff's: any teacher or admin, as the api's own catalog
 *  decides (`api/src/offerings/catalog.ts`). */
export const isStaff = (me: Me["me"]) =>
  me.roles.includes("teacher") || me.roles.includes("admin");
