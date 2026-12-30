import { createBrowserRouter, redirect } from "react-router";
import { ApiError } from "./api/client.ts";
import { meQuery, queryClient } from "./api/queries.ts";
import { dashboardRoutes } from "./areas/dashboard.tsx";
import { materiasRoutes } from "./areas/materias.tsx";
import { proyectoRoutes } from "./areas/proyecto.tsx";
import { Empty } from "./empty.tsx";
import type { Handle } from "./shell/nav.ts";
import { Shell } from "./shell/shell.tsx";

/**
 * The 2027 shell (`navigation-shell.md`): Inicio, Materias, Proyecto and
 * Dashboard, each area in its own file with its routes and its local nav.
 *
 * Loaders `ensureQueryData` the same keys the screens read with hooks, so a
 * screen never fetches what its route already did.
 */
export const router = createBrowserRouter([
  {
    id: "root",
    element: <Shell />,
    // Signed in or off to the login: every route below needs a session, and
    // asking once here is what makes the 401 a redirect rather than a screen.
    loader: async () => {
      try {
        return await queryClient.ensureQueryData(meQuery);
      } catch (cause) {
        // `api()` already sent the browser to the login. Never settle, so
        // nothing renders an error for the moment the page is still here.
        if (cause instanceof ApiError && cause.status === 401) {
          return new Promise<never>(() => {});
        }
        throw cause;
      }
    },
    children: [
      {
        index: true,
        handle: { area: "inicio" } satisfies Handle,
        element: (
          <Empty title="Inicio">
            La entrada a tic-ai, hosticer, MEV y giTIC.
          </Empty>
        ),
      },
      ...proyectoRoutes,
      ...dashboardRoutes,
      // Its `:year/:subject/:offering` ranks below every static path above.
      ...materiasRoutes,
      { path: "*", loader: () => redirect("/") },
    ],
  },
]);
