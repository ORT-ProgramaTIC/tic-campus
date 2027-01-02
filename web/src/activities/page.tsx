import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Copy, Plus } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router";
import {
  activitiesQuery,
  articlesQuery,
  examsQuery,
  gradingQuery,
  useActivityChange,
  useOfferings,
  useSaveExam,
  useSaveGrading,
} from "../api/queries.ts";
import type {
  Activity,
  ActivityRun,
  Article,
  Grading,
  MyOffering,
} from "../api/types.ts";
import { ConfirmButton } from "../confirm.tsx";
import { rotationName } from "../labels.ts";
import { Problem } from "../problem.tsx";
import { Toggle } from "../toggle.tsx";
import { Instructions } from "./instructions.tsx";
import { Papers } from "./papers.tsx";
import { DateField } from "./date-field.tsx";
import {
  dueLabel,
  examLabel,
  formatDue,
  toInstant,
  today,
  toLocal,
} from "./dates.ts";
import {
  CoversField,
  GradingFields,
  NOT_MARKED,
  TeamFields,
  TemplateField,
  examGrading,
  gradingLabel,
  revisionsLabel,
  useCoverable,
} from "./fields.tsx";
import { FIELD, PRIMARY, SECONDARY, STATE_TONE } from "./ui.ts";
import { examState, stateOf } from "./versions.ts";

export const CARD = "rounded-3xl border border-line bg-card p-6";
export const LINK =
  "inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-medium text-lilac-700 hover:bg-lilac-50";

/** One version of an activity: what it is, and the courses that run it. */
export function ActivityPage({
  offerings,
  exam = false,
}: {
  offerings: MyOffering[];
  exam?: boolean;
}) {
  const { subjectId } = offerings[0];
  const activities = useQuery(activitiesQuery);
  const articles = useQuery(articlesQuery(subjectId));
  const { data } = activities;
  const error = activities.error ?? articles.error;
  const id = Number(useParams().activity);
  const activity = data?.find(
    (one) => one.id === id && one.subject_id === subjectId,
  );
  const article = articles.data?.find((one) => one.activityId === id);
  const everyone = useOfferings();
  const nameOf = (offeringId: number) => {
    const course = [...offerings, ...(everyone.data ?? [])].find(
      (one) => one.offeringId === offeringId,
    );
    // shortcut: a past year's course has no name here, add it when the api
    // lists them.
    return course ? rotationName(course) : "Otro año";
  };

  return (
    <div className="space-y-4">
      <Link
        to=".."
        relative="path"
        className="inline-flex items-center gap-1.5 text-sm text-ink-muted hover:text-ink"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {exam ? "Exámenes" : "Actividades"}
      </Link>
      {error && <Problem error={error} />}
      {data && !activity && (
        <p className={`${CARD} text-sm text-ink-muted`}>
          {exam ? "No existe ese examen." : "No existe esa actividad."}
        </p>
      )}
      {activity && articles.data && (
        // Another activity starts with its forms closed.
        <div key={id} className="space-y-4">
          <Details
            exam={exam}
            activity={activity}
            all={data!}
            offerings={offerings}
          />
          <Instructions
            exam={exam}
            activity={activity}
            offerings={offerings}
            article={article}
          />
          {exam && (
            <Papers activity={activity} offerings={offerings} nameOf={nameOf} />
          )}
          {everyone.error && <Problem error={everyone.error} />}
          <Courses
            exam={exam}
            activity={activity}
            offerings={offerings}
            nameOf={nameOf}
            closed={!!article && article.year !== offerings[0].year}
          />
        </div>
      )}
    </div>
  );
}

function Details({
  exam,
  activity,
  all,
  offerings,
}: {
  exam: boolean;
  activity: Activity;
  all: Activity[];
  offerings: MyOffering[];
}) {
  const covers = useQuery(examsQuery).data?.get(activity.id) ?? [];
  const [editing, setEditing] = useState(false);
  const navigate = useNavigate();
  const [repo] = activity.resources;
  const name = `${activity.title} (${activity.version})`;
  const accepted = activity.runs.some((run) =>
    run.groups.some((group) => group.accepted_at),
  );
  const rows: [string, ReactNode][] = exam
    ? covers.length
      ? [
          [
            "Recupera",
            all
              .filter((one) => covers.includes(one.id))
              .map((one) => one.title)
              .join("\n"),
          ],
        ]
      : []
    : [
        [
          "Modalidad",
          activity.kind === "individual"
            ? "Individual"
            : [
                "En equipos",
                activity.students_form_teams
                  ? "los arman estudiantes"
                  : "los arma docente",
                activity.max_team_size && `hasta ${activity.max_team_size}`,
              ]
                .filter(Boolean)
                .join(" · "),
        ],
        [
          "Repositorio",
          repo ? (
            <>
              {repo.template ?? "Repo vacío"} ·{" "}
              <span className="font-mono">{activity.slug}</span>
            </>
          ) : (
            "Sin repo"
          ),
        ],
      ];

  return (
    <section className={CARD}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h1 className="min-w-0 text-xl font-semibold wrap-break-word">
          {activity.title}
        </h1>
        <span className="rounded-full bg-lilac-100 px-2.5 py-0.5 text-xs font-medium text-lilac-700">
          {activity.version}
        </span>
        {activity.archived_at && (
          <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-ink-muted">
            {exam ? "Archivado" : "Archivada"}
          </span>
        )}
      </div>
      {editing ? (
        <DetailsForm
          exam={exam}
          activity={activity}
          covers={covers}
          all={all}
          offerings={offerings}
          close={() => setEditing(false)}
        />
      ) : (
        <>
          {rows.length > 0 && (
            <dl className="mt-4 divide-y divide-line rounded-xl border border-line text-sm">
              {rows.map(([label, value]) => (
                <div key={label} className="gap-4 px-4 py-3 sm:flex">
                  <dt className="w-32 shrink-0 text-ink-muted">{label}</dt>
                  <dd className="min-w-0 wrap-break-word whitespace-pre-line">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-3">
            {!activity.archived_at && (
              <button
                type="button"
                onClick={() => setEditing(true)}
                className={SECONDARY}
              >
                Editar
              </button>
            )}
            <Link
              to={`../${exam ? "nuevo" : "nueva"}?desde=${activity.id}`}
              relative="path"
              className={LINK}
            >
              <Copy className="size-4" aria-hidden />
              Nueva versión
            </Link>
            <div className="ml-auto flex">
              {!activity.archived_at && (
                <Confirm
                  label="Archivar"
                  question={`¿Archivar ${name}?`}
                  path={`/activities/${activity.id}/archive`}
                />
              )}
              {!accepted && (
                <Confirm
                  label="Borrar"
                  question={`¿Borrar ${name}?`}
                  method="DELETE"
                  path={`/activities/${activity.id}`}
                  onDone={() => navigate("..", { relative: "path" })}
                />
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}

function DetailsForm({
  exam,
  activity,
  covers: before,
  all,
  offerings,
  close,
}: {
  exam: boolean;
  activity: Activity;
  /** What it replaces, if it is a recuperatorio. */
  covers: number[];
  all: Activity[];
  offerings: MyOffering[];
  close: () => void;
}) {
  const [draft, setDraft] = useState({
    title: activity.title,
    version: activity.version,
    studentsForm: activity.students_form_teams,
    maxSize: String(activity.max_team_size ?? ""),
    resources: activity.resources,
  });
  const [covers, setCovers] = useState(before);
  const coverable = useCoverable(all, offerings, before);
  const change = useActivityChange();
  const saveExam = useSaveExam(activity.subject_id);
  const save = async (event: FormEvent) => {
    event.preventDefault();
    try {
      if (covers !== before) {
        await saveExam.mutateAsync({ activityId: activity.id, covers });
      }
      await change.mutateAsync({
        method: "PATCH",
        path: `/activities/${activity.id}`,
        body: {
          title: draft.title.trim(),
          version: draft.version.trim(),
          resources: draft.resources,
          ...(activity.kind === "team" && {
            students_form_teams: draft.studentsForm,
            max_team_size: draft.maxSize ? Number(draft.maxSize) : null,
          }),
        },
      });
    } catch {
      return; // Each one's `error` is on screen.
    }
    close();
  };

  return (
    <form onSubmit={(event) => void save(event)} className="mt-4 space-y-5">
      <div className="grid gap-5 sm:grid-cols-[1fr_12rem]">
        <label className="block text-sm font-medium">
          Título
          <input
            value={draft.title}
            onChange={(event) =>
              setDraft({ ...draft, title: event.target.value })
            }
            required
            pattern=".*\S.*"
            maxLength={200}
            className={FIELD}
          />
        </label>
        <label className="block text-sm font-medium">
          Versión
          <input
            value={draft.version}
            onChange={(event) =>
              setDraft({ ...draft, version: event.target.value })
            }
            required
            pattern=".*\S.*"
            maxLength={40}
            className={FIELD}
          />
        </label>
      </div>
      {activity.kind === "team" && (
        <TeamFields
          studentsForm={draft.studentsForm}
          maxSize={draft.maxSize}
          onChange={(fields) => setDraft({ ...draft, ...fields })}
        />
      )}
      {!exam && (
        <TemplateField
          subjectId={activity.subject_id}
          kind={activity.kind}
          resources={draft.resources}
          onChange={(resources) => setDraft({ ...draft, resources })}
        />
      )}
      {before.length > 0 && coverable && (
        <CoversField options={coverable} value={covers} onChange={setCovers} />
      )}
      {saveExam.error && <Problem error={saveExam.error} />}
      {change.error && <Problem error={change.error} />}
      <FormButtons
        pending={change.isPending || saveExam.isPending}
        close={close}
      />
    </form>
  );
}

function FormButtons({
  pending,
  close,
}: {
  pending: boolean;
  close: () => void;
}) {
  return (
    <div className="flex justify-end gap-3">
      <button type="button" onClick={close} className={SECONDARY}>
        Cancelar
      </button>
      <button type="submit" disabled={pending} className={PRIMARY}>
        Guardar
      </button>
    </div>
  );
}

function Courses({
  exam,
  activity,
  offerings,
  nameOf,
  closed,
}: {
  exam: boolean;
  activity: Activity;
  offerings: MyOffering[];
  nameOf: (offeringId: number) => string;
  /** Of a past year: another course takes a new version. */
  closed: boolean;
}) {
  const { subjectId } = offerings[0];
  const gradings = useQuery(gradingQuery(subjectId));
  const slug = useQuery(articlesQuery(subjectId)).data?.find(
    (one) => one.activityId === activity.id,
  )?.slug;
  const retake = !!useQuery(examsQuery).data?.get(activity.id)?.length;
  const gradingOf = (runId: number) =>
    gradings.data?.find((one) => one.runId === runId) ?? NOT_MARKED;
  // A run's id, or "new".
  const [open, setOpen] = useState<number | "new" | null>(null);
  const missing = offerings.filter(
    (one) => !activity.runs.some((run) => run.offering_id === one.offeringId),
  );
  const people = activity.kind === "team" ? "Equipos" : "Estudiantes";
  const now = new Date();
  const close = () => setOpen(null);

  return (
    <section className={CARD}>
      <h2 className="text-lg font-semibold">Cursos</h2>
      {gradings.error && <Problem error={gradings.error} />}
      <ul className="mt-4 divide-y divide-line rounded-xl border border-line text-sm">
        {activity.runs.map((run) => {
          const mine = offerings.find(
            (one) => one.offeringId === run.offering_id,
          );
          const marks = !!mine?.marks;
          const name = nameOf(run.offering_id);
          const state = stateOf(run, now);
          const live = !run.ended_at && !activity.archived_at;
          return (
            <li key={run.id} className="px-4 py-3">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="w-8 shrink-0 font-medium sm:w-16">{name}</span>
                <span className="min-w-0 flex-1 text-ink-muted">
                  {(exam ? examLabel : dueLabel)(run.due_at)}
                  {marks && gradings.data && (
                    <span className="block">
                      {gradingLabel(gradingOf(run.id))}
                      {gradingOf(run.id).type && (
                        <span className="block">
                          {revisionsLabel(gradingOf(run.id))}
                        </span>
                      )}
                    </span>
                  )}
                  {state === "Programada" && (
                    <span className="block">
                      Publicación: {formatDue(run.published_at)}
                    </span>
                  )}
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${STATE_TONE[state]}`}
                >
                  {exam ? examState(state) : state}
                </span>
                {open !== run.id && (
                  <div className="flex flex-wrap max-sm:w-full max-sm:justify-end">
                    {mine &&
                      slug &&
                      run.published_at &&
                      new Date(run.published_at) <= now && (
                        <Link
                          to={`${mine.path}/home/${slug}`}
                          aria-label={`Ver en la materia, ${name}`}
                          className={LINK}
                        >
                          Ver
                        </Link>
                      )}
                    {!exam && (
                      <Link
                        to={`cursos/${run.id}`}
                        aria-label={`${people} de ${name}`}
                        className={LINK}
                      >
                        {people}
                      </Link>
                    )}
                    {retake && marks && gradingOf(run.id).type && (
                      <Link
                        to={`estudiantes/${run.offering_id}`}
                        aria-label={`Estudiantes de ${name}`}
                        className={LINK}
                      >
                        Estudiantes
                      </Link>
                    )}
                    {marks && gradingOf(run.id).type && (
                      <Link
                        to={`cursos/${run.id}/notas`}
                        aria-label={`Calificar ${name}`}
                        className={LINK}
                      >
                        Calificar
                      </Link>
                    )}
                    {live && (
                      <>
                        <button
                          type="button"
                          aria-label={`Editar ${name}`}
                          onClick={() => setOpen(run.id)}
                          className={LINK}
                        >
                          Editar
                        </button>
                        <Confirm
                          label="Terminar"
                          question={`¿Terminar ${activity.title} en ${name}?`}
                          path={`/activity-runs/${run.id}/end`}
                        />
                      </>
                    )}
                  </div>
                )}
              </div>
              {live && open === run.id && gradings.data && (
                <CourseForm
                  exam={exam}
                  run={run}
                  subjectId={subjectId}
                  activityId={activity.id}
                  before={gradingOf(run.id)}
                  marks={marks}
                  path={`/activity-runs/${run.id}`}
                  close={close}
                />
              )}
            </li>
          );
        })}
        {activity.runs.length === 0 && (
          <li className="px-4 py-3 text-ink-muted">Sin cursos</li>
        )}
        {open === "new" && gradings.data && (
          <li className="px-4 py-3">
            <CourseForm
              exam={exam}
              missing={missing}
              subjectId={subjectId}
              activityId={activity.id}
              // The other courses' is the likely one.
              before={
                activity.runs[0] ? gradingOf(activity.runs[0].id) : NOT_MARKED
              }
              path={`/activities/${activity.id}/runs`}
              close={close}
            />
          </li>
        )}
      </ul>
      {!activity.archived_at &&
        !closed &&
        missing.length > 0 &&
        open !== "new" && (
          <button
            type="button"
            onClick={() => setOpen("new")}
            className={`${LINK} mt-3`}
          >
            <Plus className="size-4" aria-hidden />
            Agregar curso
          </button>
        )}
    </section>
  );
}

type Publish = "draft" | "now" | "later";

/** An activity in a course that does not have it yet: its form, set to publish. */
export function PublishInCourse({
  article,
  offering,
  close,
}: {
  article: Article;
  offering: MyOffering;
  close: () => void;
}) {
  const { subjectId } = offering;
  const activityId = article.activityId!;
  const gradings = useQuery(gradingQuery(subjectId));
  const exams = useQuery(examsQuery);
  const error = gradings.error ?? exams.error;
  // The other courses' is the likely one.
  const other = article.courses.find((one) => one.runId)?.runId;
  if (error) return <Problem error={error} />;
  if (!gradings.data || !exams.data) return null;
  return (
    <CourseForm
      publishing
      exam={exams.data.has(activityId)}
      missing={[offering]}
      subjectId={subjectId}
      activityId={activityId}
      before={gradings.data.find((one) => one.runId === other) ?? NOT_MARKED}
      path={`/activities/${activityId}/runs`}
      close={close}
    />
  );
}

/** A run's dates and how it is marked; without a `run`, a new one for a `missing` course. */
function CourseForm({
  publishing = false,
  exam,
  run,
  missing,
  subjectId,
  activityId,
  before,
  marks,
  path,
  close,
}: {
  /** Opened to publish in the one `missing` course, which is named outside. */
  publishing?: boolean;
  exam: boolean;
  run?: ActivityRun;
  missing?: MyOffering[];
  subjectId: number;
  activityId: number;
  before: Grading;
  /** Whether the run's course uses marks; a new one's is the chosen one's. */
  marks?: boolean;
  path: string;
  close: () => void;
}) {
  const [offering, setOffering] = useState(missing?.[0]?.offeringId);
  const [due, setDue] = useState(toLocal(run?.due_at ?? null));
  // As it was on opening: a scheduled date may pass meanwhile.
  const [published] = useState(
    !!run?.published_at && new Date(run.published_at) <= new Date(),
  );
  const [publish, setPublish] = useState<Publish>(
    publishing || published ? "now" : run?.published_at ? "later" : "draft",
  );
  const [publishAt, setPublishAt] = useState(
    published ? "" : toLocal(run?.published_at ?? null),
  );
  const [grading, setGrading] = useState(exam ? examGrading(before) : before);
  const change = useActivityChange();
  const saveGrading = useSaveGrading(subjectId);
  /** A new run saved, and its grading not: only that is left to do. */
  const [made, setMade] = useState(false);
  const usesMarks =
    marks ?? !!missing?.find((one) => one.offeringId === offering)?.marks;

  const save = async (event: FormEvent) => {
    event.preventDefault();
    try {
      if (!made) {
        await change.mutateAsync({
          method: run ? "PATCH" : "POST",
          path,
          body: {
            ...(!run && { offering_id: offering }),
            due_at: toInstant(due),
            // Left published, it keeps the date it came out.
            ...(!(published && publish === "now") && {
              published_at:
                publish === "draft"
                  ? null
                  : publish === "now"
                    ? new Date().toISOString()
                    : toInstant(publishAt),
            }),
          },
        });
        if (!run) setMade(true);
      }
      if (usesMarks && (grading !== before || (!run && grading.type))) {
        await saveGrading.mutateAsync({
          activityId,
          offeringIds: [run?.offering_id ?? offering!],
          grading,
        });
      }
    } catch {
      return; // Each one's `error` is on screen.
    }
    close();
  };

  return (
    <form onSubmit={(event) => void save(event)} className="space-y-5 py-3">
      {missing && !publishing && (
        <label className="block text-sm font-medium">
          Curso
          <select
            value={offering}
            onChange={(event) => setOffering(Number(event.target.value))}
            className={`${FIELD} sm:w-40`}
          >
            {missing.map((one) => (
              <option key={one.offeringId} value={one.offeringId}>
                {rotationName(one)}
              </option>
            ))}
          </select>
        </label>
      )}
      <div>
        <p className="mb-1.5 font-medium">
          {exam ? (
            "Fecha del examen"
          ) : (
            <>
              Fecha de entrega{" "}
              <span className="text-ink-muted">(opcional)</span>
            </>
          )}
        </p>
        <DateField
          label={exam ? "Fecha del examen" : "Fecha de entrega"}
          edge={exam ? "start" : "end"}
          required={exam}
          value={due}
          onChange={setDue}
        />
      </div>
      {usesMarks && (
        <GradingFields exam={exam} value={grading} onChange={setGrading} />
      )}
      <Toggle<Publish>
        label="Publicación"
        options={[
          { value: "draft", label: exam ? "Oculto" : "Oculta" },
          {
            value: "now",
            label: !published ? "Ahora" : exam ? "Publicado" : "Publicada",
          },
          { value: "later", label: "Más adelante" },
        ]}
        value={publish}
        onChange={setPublish}
      />
      {publish === "later" && (
        <div>
          <p className="mb-1.5 font-medium">Fecha de publicación</p>
          <DateField
            label="Fecha de publicación"
            edge="start"
            value={publishAt}
            onChange={setPublishAt}
            required
            min={today()}
          />
        </div>
      )}
      {change.error && <Problem error={change.error} />}
      {saveGrading.error && <Problem error={saveGrading.error} />}
      <FormButtons
        pending={change.isPending || saveGrading.isPending}
        close={close}
      />
    </form>
  );
}

/** A button for what tic-registry cannot undo: it asks first. */
export function Confirm({
  method,
  path,
  ...props
}: {
  label: string;
  question: string;
  method?: "DELETE";
  path: string;
  onDone?: () => void;
}) {
  const change = useActivityChange();
  return (
    <ConfirmButton
      {...props}
      run={() => change.mutateAsync({ method, path })}
    />
  );
}
