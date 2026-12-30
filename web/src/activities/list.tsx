import { useQuery } from "@tanstack/react-query";
import { Copy, Plus } from "lucide-react";
import { Link, useSearchParams } from "react-router";
import { activitiesQuery, useOfferings } from "../api/queries.ts";
import type { MyOffering } from "../api/types.ts";
import { rotationName } from "../labels.ts";
import { PRIMARY } from "./ui.ts";
import { families, stateOf, viewOf, VIEWS, type View } from "./versions.ts";

const VIEW_LABEL: Record<View, string> = {
  actuales: "Este año",
  anteriores: "Anteriores",
  archivadas: "Archivadas",
};

const STATE_TONE: Record<string, string> = {
  Borrador: "bg-gray-100 text-gray-700",
  Programada: "bg-amber-50 text-amber-700",
  Publicada: "bg-emerald-50 text-emerald-700",
  Terminada: "bg-gray-100 text-ink-muted",
};

const DUE = new Intl.DateTimeFormat("es-AR", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: "America/Argentina/Buenos_Aires",
});

/** Dashboard › Actividades: a subject's activities, versions together. */
export function ActivityList({ offerings }: { offerings: MyOffering[] }) {
  const activities = useQuery(activitiesQuery);
  // Everyone's courses of the subject, not only the caller's.
  const everyone = useOfferings();
  const asked = useSearchParams()[0].get("ver") as View;
  const view = VIEWS.includes(asked) ? asked : "actuales";

  const subjectId = offerings[0].subjectId;
  const courses = new Map(
    [...(everyone.data ?? []), ...offerings]
      .filter((one) => one.subjectId === subjectId)
      .map((one) => [one.offeringId, one]),
  );
  const thisYear = new Set(courses.keys());
  const now = new Date();
  const all = families(
    (activities.data ?? []).filter((one) => one.subject_id === subjectId),
  );
  const shown = all.filter((family) =>
    family.versions.some((one) => viewOf(one, thisYear) === view),
  );
  const error = activities.error ?? everyone.error;

  return (
    <section className="rounded-3xl border border-line bg-card p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Actividades</h1>
        <Link
          to="nueva"
          className={`${PRIMARY} inline-flex items-center gap-2`}
        >
          <Plus className="size-4" aria-hidden />
          Nueva actividad
        </Link>
      </div>
      <nav className="mt-4 flex gap-2">
        {VIEWS.map((one) => (
          <Link
            key={one}
            to={one === "actuales" ? "?" : `?ver=${one}`}
            aria-current={one === view ? "page" : undefined}
            className="rounded-xl px-3 py-1 text-sm text-ink-muted aria-[current=page]:bg-lilac-50 aria-[current=page]:text-lilac-700"
          >
            {VIEW_LABEL[one]}
          </Link>
        ))}
      </nav>

      {error && (
        <p role="alert" className="mt-6 text-sm text-red-600">
          {error.message}
        </p>
      )}
      {!error && !activities.isPending && !everyone.isPending && (
        <ul className="mt-4 divide-y divide-line">
          {shown.map((family) => (
            <li key={family.id} className="py-4">
              <h2 className="font-semibold">{family.title}</h2>
              <ul>
                {family.versions
                  .filter((one) => viewOf(one, thisYear) === view)
                  .map((one) => (
                    <li
                      key={one.id}
                      className="mt-2 flex flex-wrap items-start gap-x-6 gap-y-2 text-sm"
                    >
                      <span className="w-20 shrink-0">
                        <span className="rounded-full bg-lilac-100 px-2.5 py-0.5 text-xs font-medium text-lilac-700">
                          {one.version}
                        </span>
                      </span>
                      <span className="w-24 shrink-0 text-ink-muted">
                        {one.kind === "team" ? "En equipos" : "Individual"}
                      </span>
                      <ul className="min-w-0 flex-1 space-y-1">
                        {one.runs.map((run) => {
                          const course = courses.get(run.offering_id);
                          const state = stateOf(run, now);
                          return (
                            <li
                              key={run.id}
                              className="flex flex-wrap items-center gap-x-4 gap-y-1"
                            >
                              {/* shortcut: a past year's course has no name
                                  here, add it when the api lists them. */}
                              {course && (
                                <span className="w-16 font-medium">
                                  {rotationName(course)}
                                </span>
                              )}
                              <span className="w-32 text-ink-muted">
                                {run.due_at
                                  ? DUE.format(new Date(run.due_at))
                                  : "Sin fecha"}
                              </span>
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${STATE_TONE[state]}`}
                              >
                                {state}
                              </span>
                            </li>
                          );
                        })}
                        {one.runs.length === 0 && (
                          <li className="text-ink-muted">Sin cursos</li>
                        )}
                      </ul>
                      <Link
                        to={`nueva?desde=${one.id}`}
                        className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1 font-medium text-lilac-700 hover:bg-lilac-50"
                      >
                        <Copy className="size-4" aria-hidden />
                        Nueva versión
                      </Link>
                    </li>
                  ))}
              </ul>
            </li>
          ))}
          {shown.length === 0 && (
            <li className="py-4 text-sm text-ink-muted">No hay actividades.</li>
          )}
        </ul>
      )}
    </section>
  );
}
