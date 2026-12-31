import { useQuery } from "@tanstack/react-query";
import { redirect, useParams, type RouteObject } from "react-router";
import { ActivityList } from "../activities/list.tsx";
import { ActivityPage } from "../activities/page.tsx";
import { MarkingPage } from "../activities/marking.tsx";
import { TeamsPage } from "../activities/teams.tsx";
import { ActivityWizard } from "../activities/wizard.tsx";
import { ArticleEditor, ArticlePreview } from "../articles/editor.tsx";
import { ArticleList } from "../articles/list.tsx";
import { myOfferingsQuery, queryClient, signedIn } from "../api/queries.ts";
import type { MyOffering } from "../api/types.ts";
import { segment, useCourse } from "../course-filter.tsx";
import { CourseNav } from "../course-nav.tsx";
import { Empty } from "../empty.tsx";
import { rotationName } from "../labels.ts";
import { isStaff, type Handle, type Link as NavItem } from "../shell/nav.ts";
import { isProyecto } from "./materias.tsx";
import { StudentPage } from "./marks-student.tsx";
import { Marks } from "./marks.tsx";
import { Inbox } from "./revisions.tsx";
import { MaterialEditor } from "./material.tsx";
import { ProgramEditor } from "./program.tsx";

/**
 * Dashboard: staff's workspace (`navigation-shell.md`). The switcher lists the
 * teacher's subjects plus Proyecto. A subject's tabs work across its
 * offerings; Actividades and Notas can be narrowed to one in the query:
 * `/dashboard/:year/:subject/notas?curso=nr5z` (none or unknown: all). Página
 * edits one course's page, picked the same way (none or unknown: the first).
 */

const SUBJECT_TABS = [
  { slug: "articulos", label: "Artículos", screen: <Articles /> },
  { slug: "actividades", label: "Actividades", screen: <Activities /> },
  { slug: "material", label: "Material", screen: <MaterialTab /> },
  { slug: "programa", label: "Programa", screen: <Program /> },
  { slug: "notas", label: "Notas", screen: <MarksTab /> },
  // shortcut: shown for every subject; hide it for those that do not opt in
  // once the api says which do.
  { slug: "revisiones", label: "Revisiones", screen: <RevisionsTab /> },
  { slug: "pagina", label: "Página", screen: <Page /> },
];

/** `/2027/sistemas-operativos/nr5z` → `/2027/sistemas-operativos`. */
const subjectPath = (offering: MyOffering) =>
  offering.path.slice(0, offering.path.lastIndexOf("/"));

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
      seen.set(path, { label: one.subjectName, to: `/dashboard${path}` });
  }
  return [...seen.values()];
}

const switcherOf = (offerings: MyOffering[], label: string) => ({
  label,
  options: [
    ...subjects(offerings),
    { label: "Proyecto", to: "/dashboard/proyecto" },
  ],
});

/** How many revision requests a subject has unanswered. */
function Waiting({ path }: { path: string }) {
  const count = useTaught(path).reduce(
    (sum, one) => sum + (one.marks ? one.openRevisions : 0),
    0,
  );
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

/** This subject's offerings, from the subject route's data. */
function useSubjectOfferings(): MyOffering[] {
  const { year, subject } = useParams();
  return useTaught(`/${year}/${subject}`);
}

function useTaught(path: string): MyOffering[] {
  return (useQuery(myOfferingsQuery).data ?? []).filter(
    (one) => one.roles.includes("teacher") && subjectPath(one) === path,
  );
}

function Activities() {
  return <ActivityList offerings={useSubjectOfferings()} />;
}
function NewActivity() {
  return <ActivityWizard offerings={useSubjectOfferings()} />;
}

function OneActivity() {
  return <ActivityPage offerings={useSubjectOfferings()} />;
}

function OneCourse() {
  return <TeamsPage offerings={useSubjectOfferings()} />;
}

function OneCourseMarks() {
  return <MarkingPage offerings={useSubjectOfferings()} />;
}

function Program() {
  const offerings = useSubjectOfferings();
  // Another subject starts with no form open.
  return <ProgramEditor key={offerings[0].subjectId} offerings={offerings} />;
}

function Articles() {
  return <ArticleList offerings={useSubjectOfferings()} />;
}

function MaterialTab() {
  return <MaterialEditor offerings={useSubjectOfferings()} />;
}

function PreviewArticle() {
  return <ArticlePreview offerings={useSubjectOfferings()} />;
}

function EditArticle() {
  return <ArticleEditor offerings={useSubjectOfferings()} />;
}

function OneStudent() {
  return <StudentPage offerings={useSubjectOfferings()} />;
}

function RevisionsTab() {
  return <Inbox offerings={useSubjectOfferings()} />;
}

function MarksTab() {
  return <Marks offerings={useSubjectOfferings()} />;
}

function Page() {
  const offerings = useSubjectOfferings();
  const course = useCourse(offerings) ?? offerings[0];
  return (
    <Empty title="Página">
      <CourseNav
        courses={offerings.map((one) => ({
          label: rotationName(one),
          to: `?curso=${segment(one)}`,
          current: one === course,
        }))}
      />
    </Empty>
  );
}

export const dashboardRoutes: RouteObject[] = [
  {
    path: "dashboard",
    handle: { area: "dashboard" } satisfies Handle,
    // Staff only; anyone else back to Inicio rather than a refusal.
    loader: async () => {
      const { me } = await signedIn();
      return isStaff(me) ? null : redirect("/");
    },
    children: [
      {
        index: true,
        // The first subject taught, else Proyecto (an admin who teaches none).
        loader: async () =>
          redirect(subjects(await taught())[0]?.to ?? "/dashboard/proyecto"),
      },
      {
        path: "proyecto",
        loader: taught,
        handle: {
          local: (data) => ({
            switcher: switcherOf(data as MyOffering[], "Proyecto"),
            tabs: [],
          }),
        } satisfies Handle,
        element: <Empty title="Proyecto" />,
      },
      {
        path: ":year/:subject",
        loader: async ({ params }) => {
          const offerings = await taught();
          const mine = offerings.filter(
            (one) => subjectPath(one) === `/${params.year}/${params.subject}`,
          );
          // Not a subject this caller teaches: to the first one they do.
          return mine.length ? offerings : redirect("/dashboard");
        },
        handle: {
          local: (data, params) => {
            const offerings = data as MyOffering[];
            const path = `/${params.year}/${params.subject}`;
            const base = `/dashboard${path}`;
            const current = offerings.find((one) => subjectPath(one) === path);
            return {
              switcher: switcherOf(offerings, current?.subjectName ?? ""),
              tabs: SUBJECT_TABS.map((tab) => ({
                label: tab.label,
                to: `${base}/${tab.slug}`,
                badge: tab.slug === "revisiones" && <Waiting path={path} />,
              })),
            };
          },
        } satisfies Handle,
        children: [
          {
            index: true,
            loader: ({ params }) =>
              redirect(
                `/dashboard/${params.year}/${params.subject}/${SUBJECT_TABS[0].slug}`,
              ),
          },
          { path: "articulos/nuevo", element: <EditArticle /> },
          { path: "articulos/:article", element: <PreviewArticle /> },
          { path: "articulos/:article/editar", element: <EditArticle /> },
          { path: "actividades/nueva", element: <NewActivity /> },
          { path: "actividades/:activity", element: <OneActivity /> },
          {
            path: "actividades/:activity/cursos/:run",
            element: <OneCourse />,
          },
          {
            path: "actividades/:activity/cursos/:run/notas",
            element: <OneCourseMarks />,
          },
          { path: "notas/:course/:student", element: <OneStudent /> },
          ...SUBJECT_TABS.map((tab) => ({
            path: tab.slug,
            element: tab.screen ?? <Empty title={tab.label} />,
          })),
        ],
      },
    ],
  },
];
