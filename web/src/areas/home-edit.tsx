import { useIsMutating, useQuery } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowUp,
  ClipboardList,
  Eye,
  EyeOff,
  FileText,
  Pencil,
  Plus,
} from "lucide-react";
import { useState } from "react";
import { Link, useRevalidator } from "react-router";
import { formatDue } from "../activities/dates.ts";
import { PublishInCourse } from "../activities/page.tsx";
import {
  articlesQuery,
  examsQuery,
  managedOfferingsQuery,
  useArticlesChange,
  useSetSection,
} from "../api/queries.ts";
import type {
  Article,
  HomeArticle,
  MyOffering,
  OfferingSummary,
  ResolvedOffering,
} from "../api/types.ts";
import {
  CourseMenu,
  DialogButton,
  STATE_ICON,
} from "../articles/course-chip.tsx";
import { everyCourse, stateIn } from "../articles/state.ts";
import { dashboardOf, rotationName } from "../labels.ts";
import { SECONDARY } from "../activities/ui.ts";
import { NewAnnouncement } from "./announcements.tsx";
import { fileUrl } from "../markdown.tsx";
import { ARROW, movedPast } from "../order.ts";
import { Problem } from "../problem.tsx";

/** A course's page while its teacher edits it, on the page itself. */

/** The tabs a course can do without. Notas has its switch in the Dashboard. */
const OPTIONAL = [
  { section: "program", label: "Programa" },
  { section: "links", label: "Material" },
] as const;

/** Stronger than the tags': these are read at a glance, down a whole page. */
export const TONE = {
  Oculto: "bg-gray-200 text-gray-700",
  Programado: "bg-amber-200 text-amber-900",
  Publicado: "bg-emerald-200 text-emerald-900",
};

export function EditTabs({ offering }: { offering: ResolvedOffering }) {
  const change = useSetSection(offering.offeringId);
  const { revalidate } = useRevalidator();
  const base = dashboardOf(offering);
  const create = `${SECONDARY} inline-flex items-center gap-1.5`;
  return (
    <>
      <div className="flex flex-wrap gap-3">
        <Link to={`${base}/articulos/nuevo`} className={create}>
          <Plus className="size-4" aria-hidden />
          Nuevo artículo
        </Link>
        <Link to={`${base}/actividades/nueva`} className={create}>
          <Plus className="size-4" aria-hidden />
          Nueva actividad
        </Link>
        <NewAnnouncement offeringId={offering.offeringId} />
      </div>
      <div className="rounded-3xl border border-line bg-card px-6 py-4">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="mr-2 font-semibold">Pestañas</h2>
          {OPTIONAL.map(({ section, label }) => {
            const on = offering.sections.includes(section);
            const Icon = on ? Eye : EyeOff;
            return (
              <button
                key={section}
                type="button"
                role="switch"
                aria-checked={on}
                disabled={change.isPending}
                onClick={() =>
                  change.mutate(
                    { section, on: !on },
                    // The tabs above come from the route's data.
                    { onSuccess: () => void revalidate() },
                  )
                }
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium hover:ring-1 hover:ring-current ${TONE[on ? "Publicado" : "Oculto"]}`}
              >
                <Icon className="size-4" aria-hidden />
                {label}
              </button>
            );
          })}
        </div>
        {change.error && <Problem error={change.error} />}
      </div>
    </>
  );
}

/** Where an article, or its activity, is edited. */
export const editorOf = (
  offering: OfferingSummary,
  { id, activityId }: Pick<Article, "id" | "activityId">,
) =>
  `${dashboardOf(offering)}/${activityId ? `actividades/${activityId}` : `articulos/${id}/editar`}`;

/** One unit's. Their order is the subject's: moving one moves it in every course. */
export function EditRows({
  articles,
  offering,
}: {
  articles: HomeArticle[];
  offering: ResolvedOffering;
}) {
  const { data, error } = useQuery(articlesQuery(offering.subjectId));
  const change = useArticlesChange(offering.subjectId);
  // A move sends the whole year: from a list not read again yet, it would undo
  // the one before.
  const busy = useIsMutating() > 0;
  const year = (data ?? []).filter(
    (one) => one.year === offering.year && !one.archivedAt,
  );
  const inYear = (article?: HomeArticle) =>
    year.find((one) => one.slug === article?.slug);
  return (
    <>
      <ul className="divide-y divide-line">
        {articles.map((article, at) => {
          const found = inYear(article);
          const arrow = (by: -1 | 1) => {
            const other = inYear(articles[at + by]);
            const Icon = by < 0 ? ArrowUp : ArrowDown;
            return (
              <button
                type="button"
                aria-label={`${by < 0 ? "Subir" : "Bajar"} ${article.title}`}
                disabled={!found || !other}
                onClick={() =>
                  !busy &&
                  change.mutate({
                    method: "PUT",
                    path: "order",
                    body: {
                      ids: movedPast(year, found!.id, other!.id).map(
                        (one) => one.id,
                      ),
                    },
                  })
                }
                className={ARROW}
              >
                <Icon className="size-4" aria-hidden />
              </button>
            );
          };
          return (
            <li
              key={article.slug}
              className="flex items-center pr-3 hover:bg-lilac-50 has-data-hidden:bg-gray-100"
            >
              <EditRow article={article} found={found} offering={offering} />
              {arrow(-1)}
              {arrow(1)}
            </li>
          );
        })}
      </ul>
      {(error ?? change.error) && <Problem error={(error ?? change.error)!} />}
    </>
  );
}

/** An article's image in a row, or its kind's icon. */
export function Logo({ article }: { article: HomeArticle }) {
  const Icon = article.activityId ? ClipboardList : FileText;
  return article.imageId ? (
    <img
      src={fileUrl(article.imageId)}
      alt=""
      className="size-11 shrink-0 rounded-xl object-cover"
    />
  ) : (
    <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-lilac-100 text-lilac-700">
      <Icon className="size-5" aria-hidden />
    </span>
  );
}

/** An article as its state here, which opens the menu that changes it. */
function EditRow({
  article,
  found,
  offering,
}: {
  article: HomeArticle;
  /** The same one in the subject's list, once that is read. */
  found: Article | undefined;
  offering: ResolvedOffering;
}) {
  const { data: exams } = useQuery(examsQuery);
  const mine = useQuery(managedOfferingsQuery).data?.find(
    (one) => one.offeringId === offering.offeringId,
  );
  const state = stateIn(
    { published: found?.published ?? true },
    article.publishedAt,
    new Date(),
  );
  const Icon = STATE_ICON[state];
  const hidden = state === "Oculto";
  const tags = [
    article.activityId &&
      (exams?.has(article.activityId) ? "Examen" : "Actividad"),
    article.isNew && "Nuevo",
    article.optional && "Opcional",
  ].filter(Boolean);
  return (
    <DialogButton
      title={article.title}
      disabled={!found || !mine}
      className="flex min-w-0 flex-1 cursor-pointer items-center gap-4 py-4 pr-3 pl-6 text-left"
      contents={(close) =>
        found &&
        mine && <CourseActions article={found} offering={mine} close={close} />
      }
    >
      <span
        data-hidden={hidden || undefined}
        className={hidden ? "opacity-50 grayscale" : ""}
      >
        <Logo article={article} />
      </span>
      <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1.5">
        <span className="min-w-0 flex-1 basis-40">
          <span
            className={`block font-medium wrap-break-word ${hidden ? "text-ink-muted" : ""}`}
          >
            {article.title}
          </span>
          {tags.length > 0 && (
            <span className="block text-sm text-ink-muted">
              {tags.join(" · ")}
            </span>
          )}
        </span>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-medium ${TONE[state]}`}
        >
          <Icon className="size-4" aria-hidden />
          {state === "Programado"
            ? `${state}: ${formatDue(article.publishedAt!)}`
            : state}
        </span>
      </span>
      <Pencil className="size-4 shrink-0 text-ink-muted" aria-hidden />
    </DialogButton>
  );
}

/** What can be done with an article in a course; as it was on opening, since
 *  the form that adds an activity goes on after the course has it. */
function CourseActions({
  article,
  offering,
  close,
}: {
  article: Article;
  offering: MyOffering;
  close: () => void;
}) {
  const course = everyCourse(article, [offering.offeringId]).find(
    (one) => one.offeringId === offering.offeringId,
  )!;
  const [adding] = useState(!!article.activityId && !course.runId);
  if (adding)
    return (
      <div className="px-2">
        <PublishInCourse article={article} offering={offering} close={close} />
      </div>
    );
  return (
    <CourseMenu
      article={article}
      course={course}
      name={rotationName(offering)}
      state={stateIn(article, course.publishedAt, new Date())}
      subjectId={offering.subjectId}
      link={{
        to: editorOf(offering, article),
        label: "Editar",
        Icon: Pencil,
      }}
      close={close}
    />
  );
}
