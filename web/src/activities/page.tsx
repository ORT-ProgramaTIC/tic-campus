import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Copy, Plus } from "lucide-react";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router";
import {
  activitiesQuery,
  useActivityChange,
  useOfferings,
} from "../api/queries.ts";
import type { Activity, ActivityRun, MyOffering } from "../api/types.ts";
import { rotationName } from "../labels.ts";
import { Toggle } from "../toggle.tsx";
import { DateField } from "./date-field.tsx";
import { dueLabel, formatDue, toInstant, today, toLocal } from "./dates.ts";
import { TeamFields, TemplateField } from "./fields.tsx";
import { FIELD, PRIMARY, SECONDARY, STATE_TONE } from "./ui.ts";
import { stateOf } from "./versions.ts";

export const CARD = "rounded-3xl border border-line bg-card p-6";
export const LINK =
  "inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-medium text-lilac-700 hover:bg-lilac-50";

/** One version of an activity: what it is, and the courses that run it. */
export function ActivityPage({ offerings }: { offerings: MyOffering[] }) {
  const { data, error } = useQuery(activitiesQuery);
  const id = Number(useParams().activity);
  const activity = data?.find(
    (one) => one.id === id && one.subject_id === offerings[0].subjectId,
  );

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link
        to=".."
        relative="path"
        className="inline-flex items-center gap-1.5 text-sm text-ink-muted hover:text-ink"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Actividades
      </Link>
      {error && <Problem error={error} />}
      {data && !activity && (
        <p className={`${CARD} text-sm text-ink-muted`}>
          No existe esa actividad.
        </p>
      )}
      {activity && (
        // Another activity starts with its forms closed.
        <div key={id} className="space-y-4">
          <Details activity={activity} />
          <Courses activity={activity} offerings={offerings} />
        </div>
      )}
    </div>
  );
}

export const Problem = ({ error }: { error: Error }) => (
  // tic-registry's refusals start in lower case.
  <p role="alert" className="text-sm text-red-600 first-letter:uppercase">
    {error.message}
  </p>
);

function Details({ activity }: { activity: Activity }) {
  const [editing, setEditing] = useState(false);
  const navigate = useNavigate();
  const [repo] = activity.resources;
  const name = `${activity.title} (${activity.version})`;
  const accepted = activity.runs.some((run) =>
    run.groups.some((group) => group.accepted_at),
  );
  const rows: [string, ReactNode][] = [
    ["Descripción", activity.description || "—"],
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
            Archivada
          </span>
        )}
      </div>
      {editing ? (
        <DetailsForm activity={activity} close={() => setEditing(false)} />
      ) : (
        <>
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
              to={`../nueva?desde=${activity.id}`}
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
  activity,
  close,
}: {
  activity: Activity;
  close: () => void;
}) {
  const [draft, setDraft] = useState({
    title: activity.title,
    version: activity.version,
    description: activity.description,
    studentsForm: activity.students_form_teams,
    maxSize: String(activity.max_team_size ?? ""),
    resources: activity.resources,
  });
  const change = useActivityChange();
  const save = (event: FormEvent) => {
    event.preventDefault();
    change.mutate(
      {
        method: "PATCH",
        path: `/activities/${activity.id}`,
        body: {
          title: draft.title.trim(),
          version: draft.version.trim(),
          description: draft.description.trim(),
          resources: draft.resources,
          ...(activity.kind === "team" && {
            students_form_teams: draft.studentsForm,
            max_team_size: draft.maxSize ? Number(draft.maxSize) : null,
          }),
        },
      },
      { onSuccess: close },
    );
  };

  return (
    <form onSubmit={save} className="mt-4 space-y-5">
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
      <label className="block text-sm font-medium">
        Descripción <span className="text-ink-muted">(opcional)</span>
        <textarea
          value={draft.description}
          onChange={(event) =>
            setDraft({ ...draft, description: event.target.value })
          }
          rows={4}
          className={FIELD}
        />
      </label>
      {activity.kind === "team" && (
        <TeamFields
          studentsForm={draft.studentsForm}
          maxSize={draft.maxSize}
          onChange={(fields) => setDraft({ ...draft, ...fields })}
        />
      )}
      <TemplateField
        subjectId={activity.subject_id}
        kind={activity.kind}
        resources={draft.resources}
        onChange={(resources) => setDraft({ ...draft, resources })}
      />
      {change.error && <Problem error={change.error} />}
      <FormButtons pending={change.isPending} close={close} />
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
  activity,
  offerings,
}: {
  activity: Activity;
  offerings: MyOffering[];
}) {
  const everyone = useOfferings();
  // A run's id, or "new".
  const [open, setOpen] = useState<number | "new" | null>(null);
  const courses = new Map(
    [...(everyone.data ?? []), ...offerings].map((one) => [
      one.offeringId,
      one,
    ]),
  );
  const missing = offerings.filter(
    (one) => !activity.runs.some((run) => run.offering_id === one.offeringId),
  );
  const people = activity.kind === "team" ? "Equipos" : "Estudiantes";
  const now = new Date();
  const close = () => setOpen(null);

  return (
    <section className={CARD}>
      <h2 className="text-lg font-semibold">Cursos</h2>
      {everyone.error && <Problem error={everyone.error} />}
      <ul className="mt-4 divide-y divide-line rounded-xl border border-line text-sm">
        {activity.runs.map((run) => {
          const course = courses.get(run.offering_id);
          // shortcut: a past year's course has no name here, add it when the
          // api lists them.
          const name = course ? rotationName(course) : "Otro año";
          const state = stateOf(run, now);
          const live = !run.ended_at && !activity.archived_at;
          return (
            <li key={run.id} className="px-4 py-3">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="w-16 shrink-0 font-medium">{name}</span>
                <span className="min-w-0 flex-1 text-ink-muted">
                  {dueLabel(run.due_at)}
                  {state === "Programada" && (
                    <span className="block">
                      Publicación: {formatDue(run.published_at)}
                    </span>
                  )}
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${STATE_TONE[state]}`}
                >
                  {state}
                </span>
                {open !== run.id && (
                  <div className="flex max-sm:w-full max-sm:justify-end">
                    <Link
                      to={`cursos/${run.id}`}
                      aria-label={`${people} de ${name}`}
                      className={LINK}
                    >
                      {people}
                    </Link>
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
              {live && open === run.id && (
                <CourseForm
                  run={run}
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
        {open === "new" && (
          <li className="px-4 py-3">
            <CourseForm
              missing={missing}
              path={`/activities/${activity.id}/runs`}
              close={close}
            />
          </li>
        )}
      </ul>
      {!activity.archived_at && missing.length > 0 && open !== "new" && (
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

/** A run's two dates; without a `run`, a new one for a `missing` course. */
function CourseForm({
  run,
  missing,
  path,
  close,
}: {
  run?: ActivityRun;
  missing?: MyOffering[];
  path: string;
  close: () => void;
}) {
  const [offering, setOffering] = useState(missing?.[0].offeringId);
  const [due, setDue] = useState(toLocal(run?.due_at ?? null));
  const [publish, setPublish] = useState<Publish>(
    run?.published_at ? "later" : "draft",
  );
  const [publishAt, setPublishAt] = useState(
    toLocal(run?.published_at ?? null),
  );
  // Once students can see it, only its deadline changes. As it was on opening:
  // a scheduled date passing meanwhile must not drop the field.
  const [published] = useState(
    !!run?.published_at && new Date(run.published_at) <= new Date(),
  );
  const change = useActivityChange();

  const save = (event: FormEvent) => {
    event.preventDefault();
    change.mutate(
      {
        method: run ? "PATCH" : "POST",
        path,
        body: {
          ...(!run && { offering_id: offering }),
          due_at: toInstant(due),
          ...(!published && {
            published_at:
              publish === "draft"
                ? null
                : publish === "now"
                  ? new Date().toISOString()
                  : toInstant(publishAt),
          }),
        },
      },
      { onSuccess: close },
    );
  };

  return (
    <form onSubmit={save} className="space-y-5 py-3">
      {missing && (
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
          Fecha de entrega <span className="text-ink-muted">(opcional)</span>
        </p>
        <DateField
          label="Fecha de entrega"
          edge="end"
          value={due}
          onChange={setDue}
        />
      </div>
      {!published && (
        <Toggle<Publish>
          label="Publicación"
          options={[
            { value: "draft", label: "Borrador" },
            { value: "now", label: "Ahora" },
            { value: "later", label: "Más adelante" },
          ]}
          value={publish}
          onChange={setPublish}
        />
      )}
      {!published && publish === "later" && (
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
      <FormButtons pending={change.isPending} close={close} />
    </form>
  );
}

/** A button for what tic-registry cannot undo: it asks first. */
export function Confirm({
  label,
  question,
  method,
  path,
  onDone,
}: {
  label: string;
  question: string;
  method?: "DELETE";
  path: string;
  onDone?: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const change = useActivityChange();
  return (
    <>
      <button
        type="button"
        onClick={() => {
          change.reset();
          dialog.current?.showModal();
        }}
        className="rounded-xl px-3 py-1.5 text-sm font-medium text-red-600 hover:bg-red-50"
      >
        {label}
      </button>
      <dialog
        ref={dialog}
        aria-label={question}
        className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-3xl border border-line bg-card p-6 text-ink backdrop:bg-ink/40"
      >
        <p className="font-semibold wrap-break-word">{question}</p>
        <p className="mt-1 text-sm text-ink-muted">No se puede deshacer.</p>
        {change.error && (
          <div className="mt-3">
            <Problem error={change.error} />
          </div>
        )}
        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={() => dialog.current?.close()}
            className={SECONDARY}
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={change.isPending}
            onClick={() =>
              // The promise, since `mutate`'s callbacks do not run once the
              // activity is gone and this with it.
              change.mutateAsync({ method, path }).then(
                () => {
                  dialog.current?.close();
                  onDone?.();
                },
                () => {}, // `change.error` shows it
              )
            }
            className="rounded-xl bg-red-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-red-700"
          >
            {label}
          </button>
        </div>
      </dialog>
    </>
  );
}
