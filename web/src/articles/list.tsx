import { useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Copy, Pencil, Plus } from "lucide-react";
import { Link, useSearchParams } from "react-router";
import { CARD, LINK } from "../activities/page.tsx";
import { PRIMARY, STATE_TONE } from "../activities/ui.ts";
import {
  articlesQuery,
  examsQuery,
  programQuery,
  useArticlesChange,
  useOfferings,
} from "../api/queries.ts";
import type { Article, MyOffering } from "../api/types.ts";
import { rotationName } from "../labels.ts";
import { ARROW, moved } from "../order.ts";
import { Problem } from "../problem.tsx";
import { Toggle } from "../toggle.tsx";
import { CourseChip } from "./course-chip.tsx";
import { byUnit, stateIn } from "./state.ts";

const VIEWS = [
  { value: "actuales", label: "Este año" },
  { value: "anteriores", label: "Anteriores" },
  { value: "archivadas", label: "Archivados" },
] as const;
type View = (typeof VIEWS)[number]["value"];

/** Dashboard › Artículos: a subject's articles, by unit. */
export function ArticleList({ offerings }: { offerings: MyOffering[] }) {
  const { subjectId, year } = offerings[0];
  const articles = useQuery(articlesQuery(subjectId));
  const { data: exams } = useQuery(examsQuery);
  const program = useQuery(programQuery(subjectId));
  const everyone = useOfferings();
  const change = useArticlesChange(subjectId);
  const [params, setParams] = useSearchParams();
  const view: View =
    VIEWS.find((one) => one.value === params.get("ver"))?.value ?? "actuales";

  const all = articles.data ?? [];
  const inView = (one: Article) =>
    one.archivedAt
      ? view === "archivadas"
      : view === (one.year === year ? "actuales" : "anteriores");
  const groups = byUnit(all.filter(inView), program.data ?? []);
  const names = new Map(
    [...(everyone.data ?? []), ...offerings].map((one) => [
      one.offeringId,
      rotationName(one),
    ]),
  );
  const current = new Set(
    all.filter((one) => one.year === year).map((one) => one.family),
  );
  const now = new Date();
  const error =
    articles.error ?? program.error ?? everyone.error ?? change.error;

  /** The whole year in the order on screen, with this one moved in its unit. */
  const move = (group: Article[], id: string, by: -1 | 1) =>
    change.mutate({
      method: "PUT",
      path: "order",
      body: {
        ids: groups
          .flatMap((one) =>
            one.articles === group ? moved(group, id, by) : one.articles,
          )
          .map((one) => one.id),
      },
    });

  return (
    <section className={CARD}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Artículos</h1>
        <Link
          to="nuevo"
          className={`${PRIMARY} inline-flex items-center gap-2`}
        >
          <Plus className="size-4" aria-hidden />
          Nuevo artículo
        </Link>
      </div>
      <div className="mt-4">
        <Toggle<View>
          label="Ver"
          hideLabel
          options={[...VIEWS]}
          value={view}
          onChange={(one) =>
            setParams(one === "actuales" ? {} : { ver: one }, { replace: true })
          }
        />
      </div>
      {error && (
        <div className="mt-6">
          <Problem error={error} />
        </div>
      )}
      {articles.data && program.data && everyone.data && (
        <>
          {groups.length === 0 && (
            <p className="mt-6 text-sm text-ink-muted">No hay artículos.</p>
          )}
          {groups.map((group) => (
            <section key={group.key} className="mt-8">
              <h2 className="font-semibold">
                {view === "anteriores" && `${group.year} · `}
                {group.title}
              </h2>
              <ul className="mt-2 divide-y divide-line rounded-2xl border border-line">
                {group.articles.map((one, at) => (
                  <li
                    key={one.id}
                    className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3"
                  >
                    <div className="min-w-0 flex-1 basis-32">
                      <Link
                        to={one.id}
                        className="font-medium wrap-break-word hover:text-lilac-700"
                      >
                        {one.title}
                      </Link>
                      {one.activityId && (
                        <span className="ml-2 rounded-full bg-lilac-100 px-2.5 py-0.5 text-xs font-medium text-lilac-700">
                          {exams?.has(one.activityId) ? "Examen" : "Actividad"}
                        </span>
                      )}
                      {one.subtitle && (
                        <p className="text-sm wrap-break-word text-ink-muted">
                          {one.subtitle}
                        </p>
                      )}
                    </div>
                    {view === "actuales" && (
                      <ul className="order-last flex w-full flex-wrap gap-2 text-xs font-medium sm:order-none sm:w-auto">
                        {one.published && one.hasUnpublishedDraft && (
                          <li
                            className={`rounded-full px-2.5 py-0.5 ${STATE_TONE.Oculto}`}
                          >
                            Cambios sin publicar
                          </li>
                        )}
                        {one.courses.map((course) => {
                          const state = stateIn(one, course.publishedAt, now);
                          return (
                            <li key={course.offeringId}>
                              <CourseChip
                                article={one}
                                course={course}
                                name={names.get(course.offeringId) ?? ""}
                                state={state}
                                subjectId={
                                  offerings.some(
                                    (mine) =>
                                      mine.offeringId === course.offeringId,
                                  )
                                    ? subjectId
                                    : null
                                }
                              />
                            </li>
                          );
                        })}
                        {one.courses.length === 0 && (
                          <li className="text-ink-muted">Sin cursos</li>
                        )}
                      </ul>
                    )}
                    {view === "actuales" && (
                      <div className="ml-auto flex">
                        <Link
                          to={
                            one.activityId
                              ? `../actividades/${one.activityId}`
                              : `${one.id}/editar`
                          }
                          relative="path"
                          aria-label={`Editar ${one.title}`}
                          className={LINK}
                        >
                          <Pencil className="size-4 sm:hidden" aria-hidden />
                          <span className="max-sm:hidden">Editar</span>
                        </Link>
                        <button
                          type="button"
                          aria-label={`Subir ${one.title}`}
                          disabled={at === 0}
                          onClick={() =>
                            !change.isPending &&
                            move(group.articles, one.id, -1)
                          }
                          className={ARROW}
                        >
                          <ArrowUp className="size-4" aria-hidden />
                        </button>
                        <button
                          type="button"
                          aria-label={`Bajar ${one.title}`}
                          disabled={at === group.articles.length - 1}
                          onClick={() =>
                            !change.isPending && move(group.articles, one.id, 1)
                          }
                          className={ARROW}
                        >
                          <ArrowDown className="size-4" aria-hidden />
                        </button>
                      </div>
                    )}
                    {view === "anteriores" && !current.has(one.family) && (
                      <Link
                        to={
                          one.activityId
                            ? `../actividades/nueva?desde=${one.activityId}`
                            : `nuevo?desde=${one.id}`
                        }
                        relative="path"
                        className={LINK}
                      >
                        <Copy className="size-4" aria-hidden />
                        Nueva versión
                      </Link>
                    )}
                    {view === "archivadas" &&
                      one.year === year &&
                      !one.activityId && (
                        <button
                          type="button"
                          disabled={change.isPending}
                          onClick={() =>
                            change.mutate({
                              method: "POST",
                              path: `${one.id}/restore`,
                            })
                          }
                          className={LINK}
                        >
                          Restaurar
                        </button>
                      )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </>
      )}
    </section>
  );
}
