import {
  Link,
  redirect,
  useParams,
  useSearchParams,
  type RouteObject,
} from "react-router";
import {
  myOfferingsQuery,
  offeringQuery,
  offeringsQuery,
  queryClient,
  useMe,
  useMyOfferings,
  useOfferings,
} from "../api/queries.ts";
import type {
  OfferingSummary,
  ResolvedOffering,
  Section,
} from "../api/types.ts";
import { CourseNav } from "../course-nav.tsx";
import { Empty } from "../empty.tsx";
import { levelLabel, levelsOf, rotationName } from "../labels.ts";
import type { Handle, Local } from "../shell/nav.ts";
import { Toggle } from "../toggle.tsx";

/**
 * Materias: a list of subjects, the caller's or all of them, then each one, read-only, at F32's stable URL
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
];

const tabsOf = (offering: ResolvedOffering) =>
  TABS.filter(
    (tab) =>
      (!tab.section || offering.sections.includes(tab.section)) &&
      // Marks are the caller's own; staff look at the page as a student sees it.
      (tab.slug !== "notas" ||
        offering.can.seeOwnMarks ||
        offering.can.manageOffering),
  );

/** Each subject once: through the course on screen, else its first one. */
function subjectsOf(
  offerings: OfferingSummary[],
  current?: number,
): OfferingSummary[] {
  const subjects = new Map<number, OfferingSummary>();
  for (const one of offerings)
    if (
      !isProyecto(one) &&
      (!subjects.has(one.subjectId) || one.offeringId === current)
    )
      subjects.set(one.subjectId, one);
  return [...subjects.values()];
}

interface Data {
  offering: ResolvedOffering;
  mine: OfferingSummary[];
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
  const mine = useMyOfferings().data ?? [];
  const everything = useOfferings().data ?? [];
  const [params, setParams] = useSearchParams();
  const me = useMe().data;
  const view = me
    ? (params.get("ver") ?? (subjectsOf(mine).length ? "mias" : "todas"))
    : "todas";

  // The caller's own course first: a subject opens on it.
  const own = new Set(mine.map((one) => one.offeringId));
  const all = [
    ...mine,
    ...everything.filter((one) => !own.has(one.offeringId)),
  ];
  const levels = [...new Set(all.flatMap(levelsOf))].sort();
  const groups = [
    ...levels.map((level) => ({
      title: levelLabel(level),
      subjects: subjectsOf(all.filter((one) => levelsOf(one).includes(level))),
    })),
    {
      title: "Otras",
      subjects: subjectsOf(all.filter((one) => levelsOf(one).length === 0)),
    },
  ].filter((group) => group.subjects.length > 0);

  return (
    <>
      <h1 className="text-xl font-semibold">Materias</h1>
      {me && (
        <div className="mt-4">
          <Toggle
            label="Ver"
            hideLabel
            options={[
              { value: "mias", label: "Mis materias" },
              { value: "todas", label: "Todas" },
            ]}
            value={view}
            onChange={(ver) => setParams({ ver }, { replace: true })}
          />
        </div>
      )}
      {view === "todas" ? (
        groups.map((group) => (
          <section key={group.title} className="mt-8">
            <h2 className="text-lg font-semibold">{group.title}</h2>
            <Cards subjects={group.subjects} />
          </section>
        ))
      ) : (
        <Cards subjects={subjectsOf(mine)} />
      )}
    </>
  );
}

function Cards({ subjects }: { subjects: OfferingSummary[] }) {
  if (subjects.length === 0)
    return <p className="mt-4 text-sm text-ink-muted">No hay materias.</p>;
  return (
    <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {[...subjects]
        .sort((a, b) => a.subjectName.localeCompare(b.subjectName, "es"))
        .map((one) => (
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
  );
}

function Tab() {
  const { year, subject, offering, tab } = useParams();
  const path = `/${year}/${subject}/`;
  const ofSubject = (all: OfferingSummary[] = []) =>
    all.filter((one) => one.path.startsWith(path));
  // Theirs, or in a subject they are not in, every course of it.
  const mine = ofSubject(queryClient.getQueryData(myOfferingsQuery.queryKey));
  const courses = mine.some((one) => one.path === path + offering)
    ? mine
    : ofSubject(queryClient.getQueryData(offeringsQuery.queryKey));
  return (
    <Empty title={TABS.find((one) => one.slug === tab)!.label}>
      <CourseNav
        // Same tab on the other course; its loader falls back if it is off.
        courses={courses.map((one) => ({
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
    loader: () =>
      Promise.all([
        queryClient.ensureQueryData(myOfferingsQuery),
        queryClient.ensureQueryData(offeringsQuery),
      ]),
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
        queryClient.ensureQueryData(offeringsQuery),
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
