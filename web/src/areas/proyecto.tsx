import type { RouteObject } from "react-router";
import { signedIn } from "../api/queries.ts";
import { Empty } from "../empty.tsx";
import type { Handle } from "../shell/nav.ts";

/**
 * Proyecto (F54): its own global item, hung from the caller's project (the
 * team), not from a rotation offering. An empty page until v1.5 (June 2027):
 * its sections are being redrawn (`navigation-shell.md`).
 */
export const proyectoRoutes: RouteObject[] = [
  {
    path: "proyecto",
    handle: { area: "proyecto" } satisfies Handle,
    loader: signedIn,
    element: <Empty title="Proyecto" />,
  },
];
