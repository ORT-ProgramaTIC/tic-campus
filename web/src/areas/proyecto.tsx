import { redirect, type RouteObject } from "react-router";
import { Empty } from "../empty.tsx";
import type { Handle } from "../shell/nav.ts";

/**
 * Proyecto (F54): its own global item, hung from the caller's project (the
 * team), not from a rotation offering. No switcher: a student has one
 * project. More tabs (forms) come when they are designed.
 */
const TABS = [
  { slug: "mi-proyecto", label: "Mi proyecto" },
  { slug: "presentaciones", label: "Presentaciones" },
  { slug: "nota", label: "Nota" },
];

const handle: Handle = {
  area: "proyecto",
  local: () => ({
    tabs: TABS.map((tab) => ({
      label: tab.label,
      to: `/proyecto/${tab.slug}`,
    })),
  }),
};

export const proyectoRoutes: RouteObject[] = [
  {
    path: "proyecto",
    handle,
    children: [
      { index: true, loader: () => redirect(`/proyecto/${TABS[0].slug}`) },
      ...TABS.map((tab) => ({
        path: tab.slug,
        element: <Empty title={tab.label} />,
      })),
    ],
  },
];
