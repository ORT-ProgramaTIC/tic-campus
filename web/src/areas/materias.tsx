import { redirect, useParams, type RouteObject } from "react-router";
import {
  myOfferingsQuery,
  offeringQuery,
  queryClient,
} from "../api/queries.ts";
import type {
  MyOffering,
  OfferingSummary,
  ResolvedOffering,
  Section,
} from "../api/types.ts";
import { Empty } from "../empty.tsx";
import { rotationName } from "../labels.ts";
import type { Handle, Local } from "../shell/nav.ts";

/**
 * Materias: the caller's subjects, read-only, at F32's stable URL
 * `/:year/:subject/:offering/:tab`. The switcher lists their offerings, the
 * tabs are the home's sections that are on (F14).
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
  { slug: "material", label: "Material", section: "articles" },
  // shortcut: always on; F52 gives activities a section of their own.
  { slug: "actividades", label: "Actividades" },
  { slug: "notas", label: "Notas", section: "marks" },
  { slug: "programa", label: "Programa", section: "program" },
  { slug: "links", label: "Links", section: "links" },
];

const tabsOf = (offering: ResolvedOffering) =>
  TABS.filter((tab) => !tab.section || offering.sections.includes(tab.section));

const subjectsOf = (mine: MyOffering[]) =>
  mine.filter((one) => !isProyecto(one));

interface Data {
  offering: ResolvedOffering;
  mine: MyOffering[];
}

const local: Handle["local"] = (data, params): Local => {
  const { offering, mine } = data as Data;
  const subjects = subjectsOf(mine);
  // Two offerings of one subject (a teacher of both) need the rotation.
  const label = (one: OfferingSummary) =>
    subjects.filter((other) => other.subjectId === one.subjectId).length > 1
      ? `${one.subjectName} · ${rotationName(one)}`
      : one.subjectName;
  return {
    switcher: {
      label: label(offering),
      // Same tab on the other subject; its loader falls back if it is off.
      options: subjects.map((one) => ({
        label: label(one),
        to: `${one.path}/${params.tab ?? ""}`,
      })),
    },
    tabs: tabsOf(offering).map((tab) => ({
      label: tab.label,
      to: `${offering.path}/${tab.slug}`,
    })),
  };
};

function Tab() {
  const { tab } = useParams();
  return <Empty title={TABS.find((one) => one.slug === tab)!.label} />;
}

export const materiasRoutes: RouteObject[] = [
  {
    path: "materias",
    handle: { area: "materias" } satisfies Handle,
    element: (
      <Empty title="Materias">No cursás ni das materias este año.</Empty>
    ),
    loader: async () => {
      const first = subjectsOf(
        await queryClient.ensureQueryData(myOfferingsQuery),
      )[0];
      return first ? redirect(first.path) : null;
    },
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
        element: (
          <Empty title="Sin secciones">
            Esta materia todavía no publicó nada.
          </Empty>
        ),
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
