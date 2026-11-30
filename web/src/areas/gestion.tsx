import { Link, redirect, useParams, type RouteObject } from "react-router";
import { meQuery, myOfferingsQuery, queryClient } from "../api/queries.ts";
import type { MyOffering } from "../api/types.ts";
import { Empty } from "../empty.tsx";
import { rotationName } from "../labels.ts";
import { isStaff, type Handle, type Link as NavItem } from "../shell/nav.ts";
import { isProyecto } from "./materias.tsx";

/**
 * Gestión: staff's workspace (`navigation-shell.md`). The switcher lists the
 * teacher's subjects plus Proyecto. A subject's tabs work across its
 * offerings, except Notas and Página, which name one in the path:
 * `/gestion/:year/:subject/notas/:offering`.
 */

const SUBJECT_TABS = [
  { slug: "actividades", label: "Actividades" },
  { slug: "articulos", label: "Artículos" },
  { slug: "notas", label: "Notas", perOffering: true },
  // shortcut: shown for every subject; hide it for those that do not opt in
  // once the api says which do.
  { slug: "revisiones", label: "Revisiones" },
  { slug: "pagina", label: "Página", perOffering: true },
];

const PROYECTO_TABS = [
  { slug: "proyectos", label: "Proyectos" },
  { slug: "cronograma", label: "Cronograma" },
  { slug: "notas", label: "Notas" },
];

/** `/2027/sistemas-operativos/nr5z` → `/2027/sistemas-operativos`. */
const subjectPath = (offering: MyOffering) =>
  offering.path.slice(0, offering.path.lastIndexOf("/"));
const offeringSegment = (offering: MyOffering) =>
  offering.path.slice(offering.path.lastIndexOf("/") + 1);

/** The offerings the caller teaches, Proyecto's left for its own entry. */
async function taught() {
  const mine = await queryClient.ensureQueryData(myOfferingsQuery);
  return mine.filter(
    (one) => one.roles.includes("teacher") && !isProyecto(one),
  );
}

/** One entry per subject, in the order the api lists offerings. */
function subjects(offerings: MyOffering[]): NavItem[] {
  const seen = new Map<string, NavItem>();
  for (const one of offerings) {
    const path = subjectPath(one);
    if (!seen.has(path))
      seen.set(path, { label: one.subjectName, to: `/gestion${path}` });
  }
  return [...seen.values()];
}

const switcherOf = (offerings: MyOffering[], label: string) => ({
  label,
  options: [
    ...subjects(offerings),
    { label: "Proyecto", to: "/gestion/proyecto" },
  ],
});

/** This subject's offerings, from the subject route's data. */
function useSubjectOfferings(): MyOffering[] {
  const { year, subject } = useParams();
  const path = `/${year}/${subject}`;
  return (queryClient.getQueryData(myOfferingsQuery.queryKey) ?? []).filter(
    (one) => one.roles.includes("teacher") && subjectPath(one) === path,
  );
}

/** A per-offering tab: its offering picker, then the screen. */
function PerOffering({ label }: { label: string }) {
  const { offering } = useParams();
  const offerings = useSubjectOfferings();
  return (
    <Empty title={label}>
      {offerings.length > 1 && (
        <nav className="mb-3 flex gap-2">
          {offerings.map((one) => (
            <Link
              key={one.offeringId}
              to={`../${offeringSegment(one)}`}
              relative="path"
              aria-current={
                offeringSegment(one) === offering ? "page" : undefined
              }
              className="rounded-xl px-3 py-1 text-sm aria-[current=page]:bg-lilac-50 aria-[current=page]:text-lilac-700"
            >
              {rotationName(one)}
            </Link>
          ))}
        </nav>
      )}
      Todavía no hay nada acá.
    </Empty>
  );
}

export const gestionRoutes: RouteObject[] = [
  {
    path: "gestion",
    handle: { area: "gestion" } satisfies Handle,
    // Staff only; anyone else back to Inicio rather than a refusal.
    loader: async () => {
      const { me } = await queryClient.ensureQueryData(meQuery);
      return isStaff(me) ? null : redirect("/");
    },
    children: [
      {
        index: true,
        // The first subject taught, else Proyecto (an admin who teaches none).
        loader: async () =>
          redirect(subjects(await taught())[0]?.to ?? "/gestion/proyecto"),
      },
      {
        path: "proyecto",
        loader: taught,
        handle: {
          local: (data) => ({
            switcher: switcherOf(data as MyOffering[], "Proyecto"),
            tabs: PROYECTO_TABS.map((tab) => ({
              label: tab.label,
              to: `/gestion/proyecto/${tab.slug}`,
            })),
          }),
        } satisfies Handle,
        children: [
          {
            index: true,
            loader: () =>
              redirect(`/gestion/proyecto/${PROYECTO_TABS[0].slug}`),
          },
          ...PROYECTO_TABS.map((tab) => ({
            path: tab.slug,
            element: <Empty title={tab.label} />,
          })),
        ],
      },
      {
        path: ":year/:subject",
        loader: async ({ params }) => {
          const offerings = await taught();
          const mine = offerings.filter(
            (one) => subjectPath(one) === `/${params.year}/${params.subject}`,
          );
          // Not a subject this caller teaches: to the first one they do.
          return mine.length ? offerings : redirect("/gestion");
        },
        handle: {
          local: (data, params) => {
            const offerings = data as MyOffering[];
            const path = `/${params.year}/${params.subject}`;
            const base = `/gestion${path}`;
            const current = offerings.find((one) => subjectPath(one) === path);
            return {
              switcher: switcherOf(offerings, current?.subjectName ?? ""),
              tabs: SUBJECT_TABS.map((tab) => ({
                label: tab.label,
                to: `${base}/${tab.slug}`,
              })),
            };
          },
        } satisfies Handle,
        children: [
          {
            index: true,
            loader: ({ params }) =>
              redirect(
                `/gestion/${params.year}/${params.subject}/${SUBJECT_TABS[0].slug}`,
              ),
          },
          ...SUBJECT_TABS.flatMap((tab): RouteObject[] =>
            tab.perOffering
              ? [
                  {
                    // No offering named: this subject's first.
                    path: tab.slug,
                    loader: async ({ params }) => {
                      const first = (await taught()).find(
                        (one) =>
                          subjectPath(one) ===
                          `/${params.year}/${params.subject}`,
                      )!;
                      return redirect(
                        `/gestion${subjectPath(first)}/${tab.slug}/${offeringSegment(first)}`,
                      );
                    },
                  },
                  {
                    path: `${tab.slug}/:offering`,
                    element: <PerOffering label={tab.label} />,
                  },
                ]
              : [{ path: tab.slug, element: <Empty title={tab.label} /> }],
          ),
        ],
      },
    ],
  },
];
