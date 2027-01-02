import { useQuery } from "@tanstack/react-query";
import { Check, Pencil } from "lucide-react";
import {
  Link,
  redirect,
  useParams,
  useSearchParams,
  type RouteObject,
} from "react-router";
import {
  managedOfferingsQuery,
  myOfferingsQuery,
  offeringQuery,
  offeringsQuery,
  queryClient,
  useManages,
  useMe,
  useMyOfferings,
  useOfferings,
} from "../api/queries.ts";
import type {
  OfferingSummary,
  ResolvedOffering,
  Section,
} from "../api/types.ts";
import { PRIMARY, SECONDARY } from "../activities/ui.ts";
import { Empty } from "../empty.tsx";
import { dashboardOf, levelLabel, levelsOf, rotationName } from "../labels.ts";
import type { Handle, Local } from "../shell/nav.ts";
import { Toggle } from "../toggle.tsx";
import { ArticlePage, HomePage } from "./home.tsx";
import { OwnMarksPage } from "./marks-summary.tsx";
import { MaterialPage } from "./material.tsx";
import { ProgramPage } from "./program.tsx";
import { RevisionsPage } from "./revisions.tsx";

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
  { slug: "material", label: "Material", section: "links" },
  { slug: "notas", label: "Notas", section: "marks" },
  { slug: "revisiones", label: "Revisiones", section: "marks" },
];

/** The built ones. */
const PAGES: Record<string, typeof HomePage | undefined> = {
  home: HomePage,
  programa: ProgramPage,
  material: MaterialPage,
  notas: OwnMarksPage,
  revisiones: RevisionsPage,
};

/** Edited on the page itself. */
const EDITABLE = ["home", "programa", "material"];

const tabsOf = (offering: ResolvedOffering) =>
  TABS.filter(
    (tab) =>
      (!tab.section || offering.sections.includes(tab.section)) &&
      // Marks are the caller's own; staff look at the page as a student sees it.
      (tab.section !== "marks" ||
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

/** How many revision requests wait for an answer under a path: a subject's or
 *  one course's. */
export function Waiting({ under }: { under: string }) {
  const count = (useQuery(managedOfferingsQuery).data ?? [])
    .filter(
      (one) =>
        one.marks &&
        one.roles.includes("teacher") &&
        `${one.path}/`.startsWith(`${under}/`),
    )
    .reduce((sum, one) => sum + one.openRevisions, 0);
  if (count === 0) return null;
  return (
    <>
      {" "}
      <span className="ml-2 rounded-full bg-lilac-700 px-2 py-0.5 text-xs font-semibold text-white tabular-nums">
        {count}
        <span className="sr-only"> pendientes</span>
      </span>
    </>
  );
}

/** Whose Notas and Revisiones are the Dashboard's. */
const onlyTeaches = ({ can }: ResolvedOffering) =>
  can.manageOffering && !can.seeOwnMarks;

interface Data {
  offering: ResolvedOffering;
  mine: OfferingSummary[];
  current: OfferingSummary[];
}

const local: Handle["local"] = (data, params): Local => {
  const { offering, mine, current } = data as Data;
  const { tab = "" } = params;
  const ofSubject = (all: OfferingSummary[]) =>
    all.filter((one) =>
      one.path.startsWith(`/${params.year}/${params.subject}/`),
    );
  // Theirs, or in a subject they are not in, every course of it.
  const theirs = ofSubject(mine);
  const courses = theirs.some((one) => one.path === offering.path)
    ? theirs
    : ofSubject(current);
  return {
    switcher: {
      label: offering.subjectName,
      // Same tab on the other subject; its loader falls back if it is off.
      options: subjectsOf(mine, offering.offeringId).map((one) => ({
        label: one.subjectName,
        to: `${one.path}/${tab}`,
      })),
    },
    // And on the other course.
    courses: courses.map((one) => ({
      label: rotationName(one),
      to: `${one.path}/${tab}`,
      current: one.path === offering.path,
    })),
    action: EDITABLE.includes(tab) && (
      <EditButton offering={offering} tab={tab} />
    ),
    tabs: tabsOf(offering).map((tab) => ({
      label: tab.label,
      to: `${offering.path}/${tab.slug}`,
      badge: tab.slug === "revisiones" && onlyTeaches(offering) && (
        <Waiting under={offering.path} />
      ),
    })),
  };
};

function Subjects() {
  const mine = (useMyOfferings().data ?? []).filter((one) => !isProyecto(one));
  const everything = (useOfferings().data ?? []).filter(
    (one) => !isProyecto(one),
  );
  const [params, setParams] = useSearchParams();
  const me = useMe().data;
  const view = me
    ? (params.get("ver") ?? (mine.length ? "mias" : "todas"))
    : "todas";

  const own = new Set(mine.map((one) => one.offeringId));
  const levels = [...new Set(everything.flatMap(levelsOf))].sort();
  const groups = [
    ...levels.map((level) => ({
      title: levelLabel(level),
      offerings: everything.filter((one) => levelsOf(one).includes(level)),
    })),
    {
      title: "Otras",
      offerings: everything.filter((one) => levelsOf(one).length === 0),
    },
  ].filter((group) => group.offerings.length > 0);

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
            <Cards offerings={group.offerings} own={own} />
          </section>
        ))
      ) : (
        <Cards offerings={mine} />
      )}
    </>
  );
}

/** A card per subject, and in it a link per course; `own` ones stand out. */
function Cards({
  offerings,
  own,
}: {
  offerings: OfferingSummary[];
  own?: Set<number>;
}) {
  if (offerings.length === 0)
    return <p className="mt-4 text-sm text-ink-muted">No hay materias.</p>;
  const subjects = Map.groupBy(offerings, (one) => one.subjectId);
  const chip = (one: OfferingSummary) =>
    `rounded-lg border px-3 py-1 text-sm font-medium ${
      own?.has(one.offeringId)
        ? "border-lilac-300 bg-lilac-100 text-lilac-700"
        : "border-line bg-canvas text-ink"
    }`;
  return (
    <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {[...subjects.values()]
        .sort((a, b) => a[0].subjectName.localeCompare(b[0].subjectName, "es"))
        .map((courses) => {
          const [first] = courses;
          const name = (
            <span className="block font-semibold wrap-break-word">
              {first.subjectName}
            </span>
          );
          const card =
            "block h-full rounded-3xl border border-line bg-card p-6";
          return (
            <li key={first.subjectId}>
              {courses.length === 1 ? (
                <Link
                  to={first.path}
                  className={`${card} hover:border-lilac-300 hover:bg-lilac-50`}
                >
                  {name}
                  <span className={`${chip(first)} mt-3 inline-block`}>
                    {rotationName(first)}
                  </span>
                </Link>
              ) : (
                <div className={card}>
                  {name}
                  <div className="mt-3 flex flex-wrap gap-2">
                    {[...courses]
                      .sort((a, b) =>
                        rotationName(a).localeCompare(rotationName(b), "es"),
                      )
                      .map((one) => (
                        <Link
                          key={one.offeringId}
                          to={one.path}
                          aria-label={`${one.subjectName} ${rotationName(one)}`}
                          className={`${chip(one)} hover:border-lilac-300 hover:bg-lilac-300 hover:text-ink`}
                        >
                          {rotationName(one)}
                        </Link>
                      ))}
                  </div>
                </div>
              )}
            </li>
          );
        })}
    </ul>
  );
}

/** Whether the page is being edited: in the query, as the button is up in the
 *  title. */
const EDIT = "editar";

function EditButton({
  offering,
  tab,
}: {
  offering: ResolvedOffering;
  tab: string;
}) {
  const manages = useManages(offering);
  const [params, setParams] = useSearchParams();
  if (!manages) return null;
  const editing = params.has(EDIT);
  const Icon = editing ? Check : Pencil;
  return (
    <button
      type="button"
      onClick={() =>
        setParams(editing ? {} : { [EDIT]: "1" }, { replace: true })
      }
      className={`${editing ? PRIMARY : SECONDARY} inline-flex shrink-0 items-center gap-2 max-sm:px-3`}
    >
      <Icon className="size-4" aria-hidden />
      <span className="max-sm:sr-only">
        {editing ? "Listo" : tab === "home" ? "Editar página" : "Editar"}
      </span>
    </button>
  );
}

function Tab() {
  const { year, subject, offering, tab } = useParams();
  const title = TABS.find((one) => one.slug === tab)!.label;
  // Read again on every visit, since a teacher may have just changed it.
  const page = useQuery(offeringQuery(year!, subject!, offering!)).data;
  const manages = useManages(page);
  const editing = useSearchParams()[0].has(EDIT);
  const Page = PAGES[tab!];
  if (!Page || !page) return <Empty title={title} />;
  return (
    <section>
      {/* The tab says it. */}
      <h1 className="sr-only">{title}</h1>
      <Page
        offering={page}
        editing={editing && manages && EDITABLE.includes(tab!)}
      />
    </section>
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
      const [offering, mine, current] = await Promise.all([
        queryClient.ensureQueryData(
          offeringQuery(params.year!, params.subject!, params.offering!),
        ),
        queryClient.ensureQueryData(myOfferingsQuery),
        queryClient.ensureQueryData(offeringsQuery),
      ]);
      return { offering, mine, current };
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
      { path: "home/:article", element: <ArticlePage /> },
      {
        path: ":tab",
        element: <Tab />,
        // A tab this home has off (or no such tab): to its first one.
        loader: async ({ params }) => {
          const offering = await queryClient.ensureQueryData(
            offeringQuery(params.year!, params.subject!, params.offering!),
          );
          const tab = tabsOf(offering).find((one) => one.slug === params.tab);
          if (!tab) return redirect(offering.path);
          const taught =
            tab.section === "marks" &&
            onlyTeaches(offering) &&
            // The Dashboard is this year's.
            (await queryClient.ensureQueryData(offeringsQuery)).some(
              (one) => one.offeringId === offering.offeringId,
            );
          return taught
            ? redirect(
                `${dashboardOf(offering)}/${tab.slug}?curso=${params.offering}`,
              )
            : null;
        },
      },
    ],
  },
];
