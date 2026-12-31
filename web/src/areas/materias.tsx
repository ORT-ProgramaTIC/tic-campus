import { Link, redirect, useParams, type RouteObject } from "react-router";
import {
  myOfferingsQuery,
  offeringQuery,
  queryClient,
  useMyOfferings,
} from "../api/queries.ts";
import type {
  MyOffering,
  OfferingSummary,
  ResolvedOffering,
  Section,
} from "../api/types.ts";
import { CourseNav } from "../course-nav.tsx";
import { Empty } from "../empty.tsx";
import { rotationName } from "../labels.ts";
import type { Handle, Local } from "../shell/nav.ts";

/**
 * Materias: a list of the caller's subjects, then each one, read-only, at F32's stable URL
 * `/:year/:subject/:offering/:tab`. The switcher lists the subjects, the tabs
 * are the home's sections that are on (F14). Each page is one course's: who is
 * in several of one subject picks which.
 */

/**
 * shortcut: Proyecto is found by subject name, which F17 says no code should
 * do. Gone once F54 serves the caller's project on its own and
 * `/api/offerings/mine` stops listing it, or lists sections.
 */
export const isProyecto = (offering: OfferingSummary) =>
  offering.subjectName === "Proyecto";

/** Tab slug, label, and the home section that turns it on. */
const TABS: { slug: string; label: string; section?: Section }[] = [
  // The activities (F52), always on.
  { slug: "home", label: "Home" },
  { slug: "programa", label: "Programa", section: "program" },
  { slug: "material", label: "Material", section: "articles" },
  { slug: "notas", label: "Notas", section: "marks" },
  { slug: "links", label: "Links", section: "links" },
];

const tabsOf = (offering: ResolvedOffering) =>
  TABS.filter((tab) => !tab.section || offering.sections.includes(tab.section));

/** Each subject once: through the course on screen, else its first one. */
function subjectsOf(mine: MyOffering[], current?: number): OfferingSummary[] {
  const subjects = new Map<number, OfferingSummary>();
  for (const one of mine)
    if (
      !isProyecto(one) &&
      (!subjects.has(one.subjectId) || one.offeringId === current)
    )
      subjects.set(one.subjectId, one);
  return [...subjects.values()];
}

interface Data {
  offering: ResolvedOffering;
  mine: MyOffering[];
}

const local: Handle["local"] = (data, params): Local => {
  const { offering, mine } = data as Data;
  return {
    switcher: {
      label: offering.subjectName,
      // Same tab on the other subject; its loader falls back if it is off.
      options: subjectsOf(mine, offering.offeringId).map((one) => ({
        label: one.subjectName,
        to: `${one.path}/${params.tab ?? ""}`,
      })),
    },
    tabs: tabsOf(offering).map((tab) => ({
      label: tab.label,
      to: `${offering.path}/${tab.slug}`,
    })),
  };
};

function Subjects() {
  const { data } = useMyOfferings();
  const subjects = subjectsOf(data ?? []);
  return (
    <>
      <h1 className="text-xl font-semibold">Materias</h1>
      {subjects.length === 0 && (
        <p className="mt-4 text-sm text-ink-muted">No hay materias.</p>
      )}
      <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {subjects.map((one) => (
          <li key={one.subjectId}>
            <Link
              to={one.path}
              className="block h-full rounded-3xl border border-line bg-card p-6 font-semibold wrap-break-word hover:border-lilac-300 hover:bg-lilac-50"
            >
              {one.subjectName}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

function Tab() {
  const { year, subject, offering, tab } = useParams();
  const path = `/${year}/${subject}/`;
  const mine = queryClient.getQueryData(myOfferingsQuery.queryKey) ?? [];
  return (
    <Empty title={TABS.find((one) => one.slug === tab)!.label}>
      <CourseNav
        // Same tab on the other course; its loader falls back if it is off.
        courses={mine
          .filter((one) => one.path.startsWith(path))
          .map((one) => ({
            label: rotationName(one),
            to: `${one.path}/${tab}`,
            current: one.path === path + offering,
          }))}
      />
    </Empty>
  );
}

export const materiasRoutes: RouteObject[] = [
  {
    path: "materias",
    handle: { area: "materias" } satisfies Handle,
    element: <Subjects />,
    loader: () => queryClient.ensureQueryData(myOfferingsQuery),
  },
  {
    path: ":year/:subject/:offering",
    handle: { area: "materias", local } satisfies Handle,
    loader: async ({ params }): Promise<Data> => {
      const [offering, mine] = await Promise.all([
        queryClient.ensureQueryData(
          offeringQuery(params.year!, params.subject!, params.offering!),
        ),
        queryClient.ensureQueryData(myOfferingsQuery),
      ]);
      return { offering, mine };
    },
    children: [
      {
        index: true,
        element: <Empty title="Sin secciones" />,
        loader: async ({ params }) => {
          const offering = await queryClient.ensureQueryData(
            offeringQuery(params.year!, params.subject!, params.offering!),
          );
          const first = tabsOf(offering)[0];
          return first ? redirect(`${offering.path}/${first.slug}`) : null;
        },
      },
      {
        path: ":tab",
        element: <Tab />,
        // A tab this home has off (or no such tab): to its first one.
        loader: async ({ params }) => {
          const offering = await queryClient.ensureQueryData(
            offeringQuery(params.year!, params.subject!, params.offering!),
          );
          return tabsOf(offering).some((tab) => tab.slug === params.tab)
            ? null
            : redirect(offering.path);
        },
      },
    ],
  },
];
