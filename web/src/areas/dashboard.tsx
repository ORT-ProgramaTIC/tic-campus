import { useQuery } from "@tanstack/react-query";
import {
  Navigate,
  Outlet,
  redirect,
  useLocation,
  useParams,
  useSearchParams,
  type RouteObject,
} from "react-router";
import { ActivityList } from "../activities/list.tsx";
import { ActivityPage } from "../activities/page.tsx";
import { MarkingPage } from "../activities/marking.tsx";
import { SittersPage } from "../activities/sitters.tsx";
import { TeamsPage } from "../activities/teams.tsx";
import { ActivityWizard } from "../activities/wizard.tsx";
import { ArticleEditor, ArticlePreview } from "../articles/editor.tsx";
import { ArticleList } from "../articles/list.tsx";
import {
  examsQuery,
  managedOfferingsQuery,
  meQuery,
  queryClient,
  signedIn,
} from "../api/queries.ts";
import type { MyOffering } from "../api/types.ts";
import { Empty } from "../empty.tsx";
import { isStaff, type Handle, type Link as NavItem } from "../shell/nav.ts";
import { isProyecto } from "./materias.tsx";
import { Comisiones } from "./comisiones.tsx";
import { AnnouncementsPage } from "./announcements.tsx";
import { StudentPage } from "./marks-student.tsx";
import { Marks } from "./marks.tsx";
import { Inbox } from "./revisions.tsx";
import { MaterialEditor } from "./material.tsx";
import { ProgramEditor } from "./program.tsx";

/**
 * Dashboard: staff's workspace (`navigation-shell.md`). The switcher lists the
 * teacher's subjects plus Proyecto; an admin's, every subject. A subject's tabs work across its
 * offerings; Actividades and Notas can be narrowed to one in the query:
 * `/dashboard/:year/:subject/notas?curso=nr5z` (none or unknown: all). A
 * course's page is edited on the page itself, in Materias.
 */

const SUBJECT_TABS = [
  { slug: "articulos", label: "Artículos", screen: <Articles /> },
  { slug: "actividades", label: "Actividades", screen: <Activities /> },
  { slug: "examenes", label: "Exámenes", screen: <Exams /> },
  { slug: "material", label: "Material", screen: <MaterialTab /> },
  { slug: "programa", label: "Programa", screen: <Program /> },
  { slug: "anuncios", label: "Anuncios", screen: <AnnouncementsTab /> },
  { slug: "notas", label: "Notas", screen: <MarksTab /> },
  // Only where some course uses marks.
  { slug: "revisiones", label: "Revisiones", screen: <RevisionsTab /> },
];

/** `/2027/sistemas-operativos/nr5z` → `/2027/sistemas-operativos`. */
const subjectPath = (offering: MyOffering) =>
  offering.path.slice(0, offering.path.lastIndexOf("/"));

/** The offerings the caller teaches, or all for an admin, Proyecto's left for its own entry. */
async function taught() {
  const mine = await queryClient.ensureQueryData(managedOfferingsQuery);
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

const COMISIONES = "/dashboard/comisiones";

/** Known by now: the area's loader waits for it. */
const isAdmin = () =>
  !!queryClient.getQueryData(meQuery.queryKey)?.me.roles.includes("admin");

const switcherOf = (offerings: MyOffering[], label: string) => ({
  label,
  options: [
    ...subjects(offerings),
    { label: "Proyecto", to: "/dashboard/proyecto" },
    ...(isAdmin() ? [{ label: "Comisiones", to: COMISIONES }] : []),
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
  return (useQuery(managedOfferingsQuery).data ?? []).filter(
    (one) => one.roles.includes("teacher") && subjectPath(one) === path,
  );
}

function Activities() {
  return <ActivityList offerings={useSubjectOfferings()} />;
}

function Exams() {
  return <ActivityList exam offerings={useSubjectOfferings()} />;
}

function NewActivity({ exam }: { exam?: boolean }) {
  return <ActivityWizard exam={exam} offerings={useSubjectOfferings()} />;
}

function OneActivity({ exam }: { exam?: boolean }) {
  return <ActivityPage exam={exam} offerings={useSubjectOfferings()} />;
}

/** An exam is an activity to whoever links to it: here it finds its tab. */
function NotAnExam() {
  const { data } = useQuery(examsQuery);
  const { pathname } = useLocation();
  const from = useSearchParams()[0].get("desde");
  const id = Number(useParams().activity ?? from);
  if (!data) return null;
  if (!data.has(id)) return <Outlet />;
  return (
    <Navigate
      replace
      to={
        from
          ? `${pathname.replace(/actividades\/nueva$/, "examenes/nuevo")}?desde=${from}`
          : pathname.replace("/actividades/", "/examenes/")
      }
    />
  );
}

function OneCourse() {
  return <TeamsPage offerings={useSubjectOfferings()} />;
}

function OneCourseSitters() {
  return <SittersPage offerings={useSubjectOfferings()} />;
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

function AnnouncementsTab() {
  return <AnnouncementsPage offerings={useSubjectOfferings()} />;
}

function RevisionsTab() {
  return <Inbox offerings={useSubjectOfferings()} />;
}

function MarksTab() {
  return <Marks offerings={useSubjectOfferings()} />;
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
        // The first subject taught; with none yet, where an admin adds them.
        loader: async () => {
          await signedIn();
          const [first] = subjects(await taught());
          return redirect(
            first?.to ?? (isAdmin() ? COMISIONES : "/dashboard/proyecto"),
          );
        },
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
        path: "comisiones",
        loader: async () => {
          await signedIn();
          return isAdmin() ? taught() : redirect("/dashboard");
        },
        handle: {
          local: (data) => ({
            switcher: switcherOf(data as MyOffering[], "Comisiones"),
            tabs: [],
          }),
        } satisfies Handle,
        element: <Comisiones />,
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
            const own = offerings.filter((one) => subjectPath(one) === path);
            return {
              switcher: switcherOf(offerings, own[0]?.subjectName ?? ""),
              tabs: SUBJECT_TABS.filter(
                ({ slug }) =>
                  slug !== "revisiones" || own.some((one) => one.marks),
              ).map((tab) => ({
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
          {
            element: <NotAnExam />,
            children: [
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
            ],
          },
          { path: "examenes/nuevo", element: <NewActivity exam /> },
          { path: "examenes/:activity", element: <OneActivity exam /> },
          {
            path: "examenes/:activity/estudiantes/:course",
            element: <OneCourseSitters />,
          },
          {
            path: "examenes/:activity/cursos/:run/notas",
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
