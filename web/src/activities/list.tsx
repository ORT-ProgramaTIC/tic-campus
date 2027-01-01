import { useQuery } from "@tanstack/react-query";
import { Copy, Plus } from "lucide-react";
import { Link, useSearchParams } from "react-router";
import {
  activitiesQuery,
  articlesQuery,
  examsQuery,
  programQuery,
  useOfferings,
} from "../api/queries.ts";
import type { ActivityRun, MyOffering } from "../api/types.ts";
import { unitLabel } from "../articles/state.ts";
import { CourseFilter, useCourse } from "../course-filter.tsx";
import { rotationName } from "../labels.ts";
import { Toggle } from "../toggle.tsx";
import { examLabel, formatDue } from "./dates.ts";
import { PRIMARY, STATE_TONE } from "./ui.ts";
import {
  examState,
  families,
  stateOf,
  viewOf,
  VIEWS,
  type View,
} from "./versions.ts";

const VIEW_LABEL: Record<View, string> = {
  actuales: "Este año",
  anteriores: "Anteriores",
  archivadas: "Archivadas",
};

/** Dashboard › Actividades: a subject's activities, versions together. */
export function ActivityList({
  offerings,
  exam = false,
}: {
  offerings: MyOffering[];
  /** Dashboard › Exámenes: the exams, and only them (F58). */
  exam?: boolean;
}) {
  const exams = useQuery(examsQuery);
  const activities = useQuery(activitiesQuery);
  // Everyone's courses of the subject, not only the caller's.
  const everyone = useOfferings();
  const [params, setParams] = useSearchParams();
  const asked = params.get("ver") as View;
  const view = VIEWS.includes(asked) ? asked : "actuales";

  const subjectId = offerings[0].subjectId;
  const articles = useQuery(articlesQuery(subjectId));
  const program = useQuery(programQuery(subjectId));
  const unitOf = (activityId: number) =>
    unitLabel(
      articles.data?.find((one) => one.activityId === activityId)?.unitId ??
        null,
      program.data ?? [],
    );
  const courses = new Map(
    [...(everyone.data ?? []), ...offerings]
      .filter((one) => one.subjectId === subjectId)
      .map((one) => [one.offeringId, one]),
  );
  const thisYear = new Set(courses.keys());
  // Past years' courses are not in the filter, so it does not reach them.
  const course = useCourse([...courses.values()]);
  const only = view === "anteriores" ? undefined : course?.offeringId;
  const inCourse = (run: ActivityRun) => !only || run.offering_id === only;
  const now = new Date();
  const all = families(
    (activities.data ?? []).filter(
      (one) =>
        one.subject_id === subjectId &&
        exams.data?.has(one.id) === exam &&
        (!only || one.runs.some(inCourse)),
    ),
  );
  const shown = all.filter((family) =>
    family.versions.some((one) => viewOf(one, thisYear) === view),
  );
  const error =
    activities.error ??
    exams.error ??
    everyone.error ??
    articles.error ??
    program.error;
  const ready =
    activities.data &&
    exams.data &&
    everyone.data &&
    articles.data &&
    program.data;

  return (
    <section className="rounded-3xl border border-line bg-card p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">
          {exam ? "Exámenes" : "Actividades"}
        </h1>
        <Link
          to={exam ? "nuevo" : "nueva"}
          className={`${PRIMARY} inline-flex items-center gap-2`}
        >
          <Plus className="size-4" aria-hidden />
          {exam ? "Nuevo examen" : "Nueva actividad"}
        </Link>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Toggle
          label="Ver"
          hideLabel
          options={VIEWS.map((one) => ({
            value: one,
            label:
              exam && one === "archivadas" ? "Archivados" : VIEW_LABEL[one],
          }))}
          value={view}
          onChange={(one) =>
            setParams(
              (params) => {
                if (one === "actuales") params.delete("ver");
                else params.set("ver", one);
                return params;
              },
              { replace: true },
            )
          }
        />
        {view !== "anteriores" && (
          <CourseFilter courses={[...courses.values()]} />
        )}
      </div>

      {error && (
        <p role="alert" className="mt-6 text-sm text-red-600">
          {error.message}
        </p>
      )}
      {!error && ready && (
        <ul className="mt-4 divide-y divide-line">
          {shown.map((family) => (
            <li key={family.id} className="py-4">
              <h2 className="font-semibold">
                <Link
                  to={String(
                    family.versions.find(
                      (one) => viewOf(one, thisYear) === view,
                    )!.id,
                  )}
                  className="hover:text-lilac-700"
                >
                  {family.title}
                </Link>
              </h2>
              <ul>
                {family.versions
                  .filter((one) => viewOf(one, thisYear) === view)
                  .map((one) => (
                    <li
                      key={one.id}
                      className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm sm:items-start sm:gap-x-6"
                    >
                      <span className="shrink-0 sm:w-20">
                        <Link
                          to={String(one.id)}
                          className="rounded-full bg-lilac-100 px-2.5 py-0.5 text-xs font-medium text-lilac-700 hover:bg-lilac-300"
                        >
                          {one.version}
                        </Link>
                      </span>
                      <span className="min-w-0 flex-1 text-ink-muted sm:w-48 sm:flex-none">
                        {exam
                          ? exams.data.get(one.id)!.length > 0 &&
                            "Recuperatorio"
                          : one.kind === "team"
                            ? "En equipos"
                            : "Individual"}
                        <span className="block wrap-break-word">
                          {unitOf(one.id)}
                        </span>
                      </span>
                      {/* On a phone, one boxed row per course under the rest. */}
                      <ul className="order-last w-full divide-y divide-line rounded-xl border border-line sm:order-none sm:w-auto sm:min-w-0 sm:flex-1 sm:space-y-1 sm:divide-y-0 sm:border-0">
                        {one.runs.filter(inCourse).map((run) => {
                          const course = courses.get(run.offering_id);
                          const state = stateOf(run, now);
                          return (
                            <li
                              key={run.id}
                              className="flex items-center gap-x-4 px-3 py-2 sm:p-0"
                            >
                              {/* shortcut: a past year's course has no name
                                  here, add it when the api lists them. */}
                              {course && (
                                <span className="w-10 shrink-0 font-medium sm:w-16">
                                  {rotationName(course)}
                                </span>
                              )}
                              <span
                                className={`flex-1 text-ink-muted sm:flex-none ${exam ? "sm:w-44" : "sm:w-32"}`}
                              >
                                {exam
                                  ? examLabel(run.due_at).replace("Fecha: ", "")
                                  : formatDue(run.due_at)}
                              </span>
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${STATE_TONE[state]}`}
                              >
                                {exam ? examState(state) : state}
                              </span>
                            </li>
                          );
                        })}
                        {one.runs.length === 0 && (
                          <li className="px-3 py-2 text-ink-muted sm:p-0">
                            Sin cursos
                          </li>
                        )}
                      </ul>
                      <Link
                        to={`${exam ? "nuevo" : "nueva"}?desde=${one.id}`}
                        className="ml-auto inline-flex sm:-my-1 items-center gap-1.5 rounded-xl px-3 py-1 font-medium text-lilac-700 hover:bg-lilac-50"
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
            <li className="py-4 text-sm text-ink-muted">
              {exam ? "No hay exámenes." : "No hay actividades."}
            </li>
          )}
        </ul>
      )}
    </section>
  );
}
