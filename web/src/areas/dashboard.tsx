import {
  Link,
  redirect,
  useParams,
  useSearchParams,
  type RouteObject,
} from "react-router";
import { ActivityList } from "../activities/list.tsx";
import { ActivityPage } from "../activities/page.tsx";
import { ActivityWizard } from "../activities/wizard.tsx";
import { meQuery, myOfferingsQuery, queryClient } from "../api/queries.ts";
import type { MyOffering } from "../api/types.ts";
import { Empty } from "../empty.tsx";
import { rotationName } from "../labels.ts";
import { isStaff, type Handle, type Link as NavItem } from "../shell/nav.ts";
import { isProyecto } from "./materias.tsx";

/**
 * Dashboard: staff's workspace (`navigation-shell.md`). The switcher lists the
 * teacher's subjects plus Proyecto. A subject's tabs work across its
 * offerings, except Notas and Página, which pick one in the query:
 * `/dashboard/:year/:subject/notas?curso=nr5z` (none or unknown: the first).
 */

const SUBJECT_TABS = [
  { slug: "actividades", label: "Actividades", screen: <Activities /> },
  { slug: "articulos", label: "Artículos" },
  { slug: "notas", label: "Notas", perOffering: true },
  // shortcut: shown for every subject; hide it for those that do not opt in
  // once the api says which do.
  { slug: "revisiones", label: "Revisiones" },
  { slug: "pagina", label: "Página", perOffering: true },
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

/** This subject's offerings, from the subject route's data. */
function useSubjectOfferings(): MyOffering[] {
  const { year, subject } = useParams();
  const path = `/${year}/${subject}`;
  return (queryClient.getQueryData(myOfferingsQuery.queryKey) ?? []).filter(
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

/** A per-offering tab: its offering picker, then the screen. */
function PerOffering({ label }: { label: string }) {
  const offerings = useSubjectOfferings();
  const curso = useSearchParams()[0].get("curso");
  const selected =
    offerings.find((one) => offeringSegment(one) === curso) ?? offerings[0];
  return (
    <Empty title={label}>
      {offerings.length > 1 && (
        <nav className="mb-3 flex gap-2">
          {offerings.map((one) => (
            <Link
              key={one.offeringId}
              to={`?curso=${offeringSegment(one)}`}
              aria-current={one === selected ? "page" : undefined}
              className="rounded-xl px-3 py-1 text-sm aria-[current=page]:bg-lilac-50 aria-[current=page]:text-lilac-700"
            >
              {rotationName(one)}
            </Link>
          ))}
        </nav>
      )}
    </Empty>
  );
}

export const dashboardRoutes: RouteObject[] = [
  {
    path: "dashboard",
    handle: { area: "dashboard" } satisfies Handle,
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
          { path: "actividades/nueva", element: <NewActivity /> },
          { path: "actividades/:activity", element: <OneActivity /> },
          ...SUBJECT_TABS.map((tab) => ({
            path: tab.slug,
            element: tab.screen ? (
              tab.screen
            ) : tab.perOffering ? (
              <PerOffering label={tab.label} />
            ) : (
              <Empty title={tab.label} />
            ),
          })),
        ],
      },
    ],
  },
];
