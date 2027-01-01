import { createBrowserRouter, redirect } from "react-router";
import { meQuery, queryClient } from "./api/queries.ts";
import { comisionesRoutes } from "./areas/comisiones.tsx";
import { dashboardRoutes } from "./areas/dashboard.tsx";
import { horarioRoutes } from "./areas/horario.tsx";
import { materiasRoutes } from "./areas/materias.tsx";
import { proyectoRoutes } from "./areas/proyecto.tsx";
import { Inicio } from "./areas/inicio.tsx";
import type { Handle } from "./shell/nav.ts";
import { Shell } from "./shell/shell.tsx";

/**
 * The 2027 shell (`navigation-shell.md`): Inicio, Materias, Horario, Proyecto,
 * Dashboard and Comisiones, each area in its own file with its routes and its
 * local nav.
 *
 * Loaders `ensureQueryData` the same keys the screens read with hooks, so a
 * screen never fetches what its route already did.
 */
export const router = createBrowserRouter([
  {
    id: "root",
    element: <Shell />,
    // Anybody may look at the subjects; a page that needs somebody asks for
    // the login in its own loader (`signedIn`).
    loader: () => queryClient.ensureQueryData(meQuery),
    children: [
      {
        index: true,
        handle: { area: "inicio" } satisfies Handle,
        loader: async () =>
          (await queryClient.ensureQueryData(meQuery))
            ? null
            : redirect("/materias"),
        element: <Inicio />,
      },
      ...horarioRoutes,
      ...proyectoRoutes,
      ...dashboardRoutes,
      ...comisionesRoutes,
      // Its `:year/:subject/:offering` ranks below every static path above.
      ...materiasRoutes,
      { path: "*", loader: () => redirect("/") },
    ],
  },
]);
