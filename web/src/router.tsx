import {
  createBrowserRouter,
  Outlet,
  redirect,
  useRouteLoaderData,
  type LoaderFunctionArgs,
} from "react-router";
import { ApiError } from "./api/client.ts";
import {
  meQuery,
  myOfferingsQuery,
  offeringQuery,
  offeringsQuery,
  queryClient,
  useOfferings,
} from "./api/queries.ts";
import type { OfferingSummary, ResolvedOffering } from "./api/types.ts";
import { Presentaciones } from "./presentaciones.tsx";
import { Cronograma } from "./cronograma.tsx";
import { Intensificacion } from "./intensificacion.tsx";
import { Nota } from "./nota.tsx";
import { Notas } from "./notas.tsx";
import { NoProyecto } from "./screens.tsx";
import { Shell } from "./shell.tsx";

/**
 * The 2026 slice of the web (`../presentations-gui.md`): the shell with only
 * Proyecto live, and F45's two screens. Routes and data only — the screens
 * are in their own files.
 *
 * Loaders `ensureQueryData` the same keys the screens read with hooks, so a
 * screen never fetches what its route already did.
 */

/**
 * Which offerings are Proyecto.
 * ponytail: matched by subject name, which F17 says no code should do — there
 * are no special subjects. The upgrade is `/api/offerings/mine` carrying each
 * home's `sections` and the header listing those with `presentations` on.
 */
export function isProyecto(offering: OfferingSummary): boolean {
  return offering.subjectName === "Proyecto";
}

/** The rotation switcher's list: every activated Proyecto offering of the
 *  current year, the caller's or not — any signed-in user reads any of them. */
export function useProyectoOfferings(): OfferingSummary[] {
  return (useOfferings().data ?? []).filter(isProyecto);
}

/** The offering the current URL names, resolved by its layout route — with
 *  `can` (does the teacher page show) and `sections`. */
export function useOffering(): ResolvedOffering {
  return useRouteLoaderData("offering") as ResolvedOffering;
}

function resolve({ params }: LoaderFunctionArgs) {
  return queryClient.ensureQueryData(
    offeringQuery(params.year!, params.subject!, params.offering!),
  );
}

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
      // December and February: Intensificación is where everybody lands.
      { index: true, loader: () => redirect("/intensificacion") },
      { path: "intensificacion", element: <Intensificacion /> },
      {
        path: "proyecto",
        element: <NoProyecto />,
        // Presentations are over (December 2026): the caller's own Proyecto
        // goes to its grades — Notas for its teachers, Nota for its students.
        // An admin with none of their own gets the first one's Notas. Anybody
        // else: `NoProyecto`. The presentation routes below stay, unlinked.
        loader: async () => {
          const [me, mine, all] = await Promise.all([
            queryClient.ensureQueryData(meQuery),
            queryClient.ensureQueryData(myOfferingsQuery),
            queryClient.ensureQueryData(offeringsQuery),
          ]);
          const own = mine.find(isProyecto);
          if (own) {
            return redirect(
              `${own.path}/${own.roles.includes("teacher") ? "notas" : "nota"}`,
            );
          }
          const first = all.find(isProyecto);
          return first && me.me.roles.includes("admin")
            ? redirect(`${first.path}/notas`)
            : null;
        },
      },
      {
        id: "offering",
        path: ":year/:subject/:offering",
        element: <Outlet />,
        loader: resolve,
        children: [
          { path: "presentaciones", element: <Presentaciones /> },
          {
            path: "presentaciones/cronograma",
            element: <Cronograma />,
            // Staff of this offering only; anyone else gets the student page
            // rather than a refusal, since that is what they came for.
            loader: async (args) => {
              const offering = await resolve(args);
              return offering.can.manageOffering
                ? null
                : redirect(`${offering.path}/presentaciones`);
            },
          },
          {
            path: "notas",
            element: <Notas />,
            // Staff only (F47), Cronograma's rule.
            loader: async (args) => {
              const offering = await resolve(args);
              return offering.can.manageOffering
                ? null
                : redirect(`${offering.path}/presentaciones`);
            },
          },
          {
            path: "nota",
            element: <Nota />,
            // The enrolled student's own (F50). Staff go to the table;
            // anyone else to the page they can read.
            loader: async (args) => {
              const offering = await resolve(args);
              if (offering.can.manageOffering) {
                return redirect(`${offering.path}/notas`);
              }
              return offering.can.seeOwnMarks
                ? null
                : redirect(`${offering.path}/presentaciones`);
            },
          },
        ],
      },
    ],
  },
]);
