import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ChevronRight,
  ClipboardList,
  ClipboardPen,
  FileText,
  Pencil,
} from "lucide-react";
import { Link, useParams } from "react-router";
import { ActivityBox } from "../activities/box.tsx";
import { dueLabel, examLabel } from "../activities/dates.ts";
import { outcomeOf } from "../activities/mark.ts";
import { groupOf } from "../activities/mine.ts";
import { CARD, LINK } from "../activities/page.tsx";
import { SECONDARY, STATE_TONE } from "../activities/ui.ts";
import {
  articlesQuery,
  examsQuery,
  gradingQuery,
  myActivitiesQuery,
  offeringQuery,
  ownMarksQuery,
  readableArticleQuery,
  useManages,
  useMe,
} from "../api/queries.ts";
import type { HomeArticle, ResolvedOffering } from "../api/types.ts";
import { homeGroups, withHidden } from "../articles/state.ts";
import { ArticleView } from "../articles/view.tsx";
import { dashboardOf } from "../labels.ts";
import { fileUrl, Text } from "../markdown.tsx";
import { CourseAnnouncements } from "./announcements.tsx";
import { editorOf, EditRows, EditTabs } from "./home-edit.tsx";
import { Mark, MarkGlance } from "./marks-summary.tsx";
import { AskRevision } from "./revisions.tsx";
import { Problem } from "../problem.tsx";

/** What was opened or closed by hand, for whoever comes back from an article. */
const toggled = new Map<string, boolean>();

/** Materias › Home: a course's articles and activities, by unit (F13). */
export function HomePage({
  offering,
  editing = false,
}: {
  offering: ResolvedOffering;
  editing?: boolean;
}) {
  const { accepted } = useMine(offering);
  const outcome = useOutcome(offering);
  const library = useQuery({
    ...articlesQuery(offering.subjectId),
    enabled: editing,
  });
  const articles = editing
    ? withHidden(offering.articles, library.data ?? [], offering.year)
    : offering.articles;
  const { loose, units } = homeGroups(articles, offering.program);
  const rows = (articles: HomeArticle[]) =>
    editing ? (
      <EditRows articles={articles} offering={offering} />
    ) : (
      <ul className="divide-y divide-line">
        {articles.map((one) => (
          <li key={one.slug}>
            <Row
              article={one}
              accepted={accepted(one)}
              outcome={outcome(one)}
            />
          </li>
        ))}
      </ul>
    );
  return (
    <div className="mt-6 space-y-4">
      {editing && <EditTabs offering={offering} />}
      {!editing && <MarkGlance offering={offering} />}
      {!editing && <CourseAnnouncements offeringId={offering.offeringId} />}
      {loose.length > 0 && (
        <div className="overflow-hidden rounded-3xl border border-line bg-card">
          {rows(loose)}
        </div>
      )}
      {articles.length === 0 && (
        <p className="text-sm text-ink-muted">No hay artículos.</p>
      )}
      {units.map(({ unit, number, articles }) => {
        const key = `${offering.offeringId} ${unit.id}`;
        return (
          <details
            key={unit.id}
            open={
              editing || (toggled.get(key) ?? articles.some((one) => one.isNew))
            }
            onToggle={(event) =>
              editing || toggled.set(key, event.currentTarget.open)
            }
            className="unfold group overflow-hidden rounded-3xl border border-line bg-card"
          >
            <summary className="flex cursor-pointer list-none items-center gap-4 bg-onyx px-6 py-4 text-white hover:bg-onyx/90 [&::-webkit-details-marker]:hidden">
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-lilac-300">
                  Unidad {number}
                </span>
                <span className="block text-lg font-semibold wrap-break-word">
                  {unit.title}
                </span>
              </span>
              <ChevronRight
                className="size-5 shrink-0 text-lilac-300 transition-transform group-open:rotate-90"
                aria-hidden
              />
            </summary>
            {rows(articles)}
          </details>
        );
      })}
    </div>
  );
}

function Row({
  article,
  accepted,
  outcome,
}: {
  article: HomeArticle;
  accepted: boolean | null;
  outcome: Outcome;
}) {
  const Icon = article.activityId ? ClipboardList : FileText;
  return (
    <Link
      to={article.slug}
      className="flex items-center gap-4 px-6 py-4 hover:bg-lilac-50"
    >
      {article.imageId ? (
        <img
          src={fileUrl(article.imageId)}
          alt=""
          className="size-11 shrink-0 rounded-xl object-cover"
        />
      ) : (
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-lilac-100 text-lilac-700">
          <Icon className="size-5" aria-hidden />
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1.5">
        <span className="min-w-0 flex-1 basis-48">
          <span className="block font-medium wrap-break-word">
            {article.title}
          </span>
          {article.subtitle && (
            <span className="block text-sm wrap-break-word text-ink-muted">
              {article.subtitle}
            </span>
          )}
        </span>
        <Facts article={article} accepted={accepted} outcome={outcome} />
      </span>
    </Link>
  );
}

/** Its deadline and its tags. */
function Facts({
  article,
  accepted,
  outcome,
}: {
  article: HomeArticle;
  accepted: boolean | null;
  outcome: Outcome;
}) {
  const { data: exams } = useQuery(examsQuery);
  const exam = !!article.activityId && !!exams?.has(article.activityId);
  const tags: [string, string][] = [];
  // Only staff are sent one the course cannot see yet.
  if (!article.public) {
    const state =
      article.publishedAt && new Date(article.publishedAt) > new Date()
        ? "Programado"
        : "Oculto";
    tags.push([state, STATE_TONE[state]]);
  }
  if (article.isNew) tags.push(["Nuevo", "bg-lilac-700 text-white"]);
  if (article.activityId)
    tags.push(
      exam
        ? [
            exams!.get(article.activityId)!.length ? "Recuperatorio" : "Examen",
            "bg-onyx text-white",
          ]
        : ["Actividad", "bg-lilac-100 text-lilac-700"],
    );
  if (article.optional) tags.push(["Opcional", "bg-sky-50 text-sky-700"]);
  if (outcome?.label) tags.push([outcome.label, outcomeTone(outcome)]);
  else if (!outcome && accepted !== null)
    tags.push(
      accepted
        ? ["Aceptada", "bg-emerald-50 text-emerald-700"]
        : ["Sin aceptar", "bg-amber-50 text-amber-700"],
    );
  if (tags.length === 0 && !article.activityId) return null;
  return (
    <span className="flex flex-wrap items-center gap-2 text-xs font-medium">
      {article.activityId && (
        <span className="mr-1 text-sm font-normal text-ink-muted">
          {(exam ? examLabel : dueLabel)(article.dueAt)}
        </span>
      )}
      {tags.map(([label, tone]) => (
        <span key={label} className={`rounded-full px-2.5 py-0.5 ${tone}`}>
          {label}
        </span>
      ))}
      {outcome?.label === null && <Mark ok={outcome.good} />}
    </span>
  );
}

type Outcome = ReturnType<typeof outcomeOf>;

const outcomeTone = ({ good }: NonNullable<Outcome>) =>
  good === null
    ? "bg-amber-50 text-amber-700"
    : good
      ? "bg-emerald-700 text-white"
      : "bg-red-600 text-white";

/** What came of each of the caller's activities (F55). */
function useOutcome(offering: ResolvedOffering | undefined) {
  const { data } = useQuery({
    ...ownMarksQuery(offering?.offeringId ?? 0),
    enabled: !!offering?.can.seeOwnMarks && offering.sections.includes("marks"),
  });
  return ({ activityId }: HomeArticle): Outcome =>
    data && activityId ? outcomeOf(data, activityId) : null;
}

/** What tic-registry has of the caller in a course's activities. `of` answers
 *  null when there is nothing: an article, or somebody else's course. */
function useMine(offering: ResolvedOffering | undefined) {
  const me = useMe().data?.me.id;
  const { data, error } = useQuery({
    ...myActivitiesQuery,
    enabled: !!offering?.can.seeOwnMarks,
  });
  const { data: exams } = useQuery(examsQuery);
  const of = (article: HomeArticle) => {
    const activity =
      article.activityId &&
      // Nobody accepts an exam.
      exams?.has(article.activityId) === false &&
      data?.find((one) => one.id === article.activityId);
    const run =
      activity &&
      activity.runs.find((one) => one.offering_id === offering?.offeringId);
    return me && run ? { activity, run, me } : null;
  };
  const accepted = (article: HomeArticle): boolean | null => {
    const mine = of(article);
    return mine && !!groupOf(mine.run, mine.me)?.accepted_at;
  };
  return { of, accepted, error };
}

/** From an article to where its teacher edits it and, if it is a marked
 *  activity, marks this course. */
function StaffLinks({
  offering,
  slug,
}: {
  offering: ResolvedOffering;
  slug: string;
}) {
  const { subjectId, year, offeringId } = offering;
  const article = useQuery(articlesQuery(subjectId)).data?.find(
    (one) => one.slug === slug && one.year === year,
  );
  const gradings = useQuery({
    ...gradingQuery(subjectId),
    enabled: !!article?.activityId && offering.sections.includes("marks"),
  }).data;
  if (!article) return null;
  const run = article.courses.find(
    (one) => one.offeringId === offeringId,
  )?.runId;
  const marked = gradings?.some((one) => one.runId === run && one.type);
  const button = `${SECONDARY} inline-flex items-center gap-2`;
  return (
    <div className="flex gap-3">
      {marked && (
        <Link
          to={`${dashboardOf(offering)}/actividades/${article.activityId}/cursos/${run}/notas`}
          className={button}
        >
          <ClipboardPen className="size-4" aria-hidden />
          Calificar
        </Link>
      )}
      <Link to={editorOf(offering, article)} className={button}>
        <Pencil className="size-4" aria-hidden />
        Editar
      </Link>
    </div>
  );
}

/** `/:year/:subject/:offering/home/:article`. */
export function ArticlePage() {
  const { year, subject, offering, article: slug } = useParams();
  const page = useQuery(offeringQuery(year!, subject!, offering!)).data;
  const { data: article, error } = useQuery(
    readableArticleQuery(`/${year}/${subject}/${offering}`, slug!),
  );
  const manages = useManages(page);
  const { of, accepted, error: away } = useMine(page);
  const mine = article && of(article);
  const outcome = useOutcome(page);
  const got = article ? outcome(article) : null;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to=".." relative="path" className={LINK}>
          <ArrowLeft className="size-4" aria-hidden />
          Home
        </Link>
        {manages && article && <StaffLinks offering={page!} slug={slug!} />}
      </div>
      {error && <Problem error={error} />}
      {article && (
        <div className={CARD}>
          <ArticleView
            {...article}
            box={
              <>
                {mine ? (
                  <ActivityBox {...mine} />
                ) : (
                  article.activityId && away && <Problem error={away} />
                )}
                {article.activityId &&
                  page?.can.seeOwnMarks &&
                  page.sections.includes("marks") && (
                    <AskRevision
                      offeringId={page.offeringId}
                      activityId={article.activityId}
                    />
                  )}
              </>
            }
          >
            <Facts
              article={article}
              // Once it is marked, that goes below, larger.
              accepted={got ? null : accepted(article)}
              outcome={null}
            />
            {got && (
              <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
                {got.label === null ? (
                  <Mark ok={got.good} large />
                ) : (
                  <span
                    className={`rounded-full px-4 py-1.5 text-lg font-semibold tabular-nums ${outcomeTone(got)}`}
                  >
                    {got.label}
                  </span>
                )}
                {got.feedback && (
                  <p className="min-w-0 flex-1 basis-60 whitespace-pre-line wrap-break-word">
                    {got.feedback}
                  </p>
                )}
              </div>
            )}
          </ArticleView>
          {article.papers.map((one) => (
            <section
              key={one.id}
              className="mt-8 border-t border-line pt-8 wrap-break-word"
            >
              <h2 className="mb-4 text-xl font-semibold">{one.title}</h2>
              <Text under={2}>{one.body}</Text>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
