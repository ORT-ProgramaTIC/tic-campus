import { useQueries, useQuery } from "@tanstack/react-query";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router";
import { formatDue } from "../activities/dates.ts";
import { MarkRow } from "../activities/marking.tsx";
import { CARD, LINK } from "../activities/page.tsx";
import { PILL, Repo, RepoLink, ROWS } from "../activities/teams.tsx";
import { FIELD, PRIMARY, SECONDARY, STATE_TONE } from "../activities/ui.ts";
import { surnameFirst } from "../activities/versions.ts";
import {
  activitiesQuery,
  examsQuery,
  courseMarksQuery,
  myActivitiesQuery,
  ownMarksQuery,
  useAnswerRevision,
  useAskRevision,
} from "../api/queries.ts";
import type {
  ActivityGroup,
  ActivityRun,
  CourseMarks,
  MyOffering,
  ResolvedOffering,
  Revision,
} from "../api/types.ts";
import { CourseFilter, segment, useCourse } from "../course-filter.tsx";
import { rotationName } from "../labels.ts";
import { Problem } from "../problem.tsx";
import { Toggle } from "../toggle.tsx";

/** Asking for a mark to be looked at again (F55): a student's button and
 *  history, and the teacher's inbox. */

/** The api's own list is `REASONS`, in `api/src/offerings/run-revisions.ts`. */
const REASONS = [
  "Estaba sin hacer",
  "Quedó incompleto",
  "Para aprobar",
  "Para mejorar nota",
  "Otro",
];

/**
 * Opens the form for one activity, while it takes requests and the student has
 * none open there. Nothing for whoever is not in the course.
 */
export function AskRevision({
  offeringId,
  activityId,
}: {
  offeringId: number;
  activityId: number;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  // Each opening starts with an empty form.
  const [opened, setOpened] = useState(0);
  const { data } = useQuery(ownMarksQuery(offeringId));
  const activity = data?.activities.find(
    (one) => one.activityId === activityId,
  );
  if (!data?.student || !activity?.published) return null;
  const { revisions, revisionsUntil: until, runId, title, type } = activity;
  const mark = data.student.marks.find((one) => one.runId === runId);
  // A class activity with nothing recorded counts as a cross.
  if (type === "numeric" && !mark?.absent && (mark?.value ?? null) === null)
    return null;
  if (data.revisions.some((one) => one.runId === runId && !one.answeredAt))
    return null;
  if (!revisions || (until && new Date(until) < new Date())) return null;
  const close = () => dialog.current?.close();
  return (
    <div className="mt-1 -ml-3 flex flex-wrap items-center gap-x-2">
      <button
        type="button"
        aria-label={`Pedir revisión de ${title}`}
        onClick={() => {
          setOpened(opened + 1);
          dialog.current?.showModal();
        }}
        className={LINK}
      >
        Pedir revisión
      </button>
      {until && (
        <span className="text-xs text-ink-muted max-sm:pl-3">
          Hasta: {formatDue(until)}
        </span>
      )}
      <dialog
        ref={dialog}
        aria-label={`Pedir revisión de ${title}`}
        className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-3xl border border-line bg-card p-6 text-sm text-ink backdrop:bg-ink/40"
      >
        <h2 className="text-lg font-semibold">Pedir revisión</h2>
        <p className="text-ink-muted wrap-break-word">{title}</p>
        {opened > 0 && (
          <AskForm
            key={opened}
            offeringId={offeringId}
            runId={runId}
            studentId={data.student.id}
            close={close}
          />
        )}
      </dialog>
    </div>
  );
}

function AskForm({
  offeringId,
  runId,
  studentId,
  close,
}: {
  offeringId: number;
  runId: number;
  studentId: number;
  close: () => void;
}) {
  const [reason, setReason] = useState("");
  const [comment, setComment] = useState("");
  const ask = useAskRevision(offeringId, runId);
  const mine = useQuery(myActivitiesQuery).data;
  const team = mine
    ?.filter((one) => one.kind === "team")
    .flatMap((one) => one.runs)
    .find((run) => run.id === runId)
    // The ones they could still join come too.
    ?.groups.map((group) => group.members)
    .find((members) => members.some((one) => one.user_id === studentId));
  const save = (event: FormEvent) => {
    event.preventDefault();
    // The button and this go once it is open: nothing to close.
    ask.mutate({ reason, comment: comment.trim() });
  };
  return (
    <form onSubmit={save} className="mt-4 space-y-4">
      {team && (
        <p>
          <span className="font-medium">Equipo:</span>{" "}
          <span className="text-ink-muted">
            {team.map((one) => `${one.name} ${one.surname}`).join(", ")}
          </span>
        </p>
      )}
      <label className="block font-medium">
        Motivo
        <select
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          required
          className={FIELD}
        >
          <option value="" disabled>
            Elegí un motivo
          </option>
          {REASONS.map((one) => (
            <option key={one}>{one}</option>
          ))}
        </select>
      </label>
      <label className="block font-medium">
        Comentario{" "}
        {reason !== "Otro" && (
          <span className="text-ink-muted">(opcional)</span>
        )}
        <span className="mt-1 block font-normal text-ink-muted">
          Contá qué cambiaste.{" "}
          <strong className="font-semibold text-ink">
            Si agregaste extras, aclará cuáles.
          </strong>
        </span>
        <textarea
          rows={3}
          maxLength={2000}
          value={comment}
          onChange={(event) => setComment(event.target.value)}
          required={reason === "Otro"}
          className={FIELD}
        />
      </label>
      {ask.error && <Problem error={ask.error} />}
      <div className="flex justify-end gap-3">
        <button type="button" onClick={close} className={SECONDARY}>
          Cancelar
        </button>
        <button type="submit" disabled={ask.isPending} className={PRIMARY}>
          Pedir revisión
        </button>
      </div>
    </form>
  );
}

/** Materias › Revisiones: the student's own, the newest first. */
export function RevisionsPage({ offering }: { offering: ResolvedOffering }) {
  const { data, error } = useQuery(ownMarksQuery(offering.offeringId));
  const mine = useQuery({
    ...myActivitiesQuery,
    enabled: !!offering.can.seeOwnMarks,
  }).data;
  if (error) return <Problem error={error} />;
  if (!data) return <></>;
  return (
    <section className={`${CARD} mt-4`}>
      {data.revisions.length === 0 ? (
        <p className="text-sm text-ink-muted">
          {data.student
            ? "No hay pedidos de revisión."
            : "No cursás esta materia."}
        </p>
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line text-sm">
          {data.revisions.toReversed().map((one) => (
            <Row
              key={one.id}
              revision={one}
              repo={repoOf(mine, one)}
              title={
                data.activities.find(({ runId }) => runId === one.runId)?.title
              }
            />
          ))}
        </ul>
      )}
    </section>
  );
}

/** The repo of whoever asked, or of their team. */
const repoOf = (
  activities:
    | { runs: ActivityRun<Pick<ActivityGroup, "repo_url" | "members">>[] }[]
    | undefined,
  revision: Revision,
) =>
  activities
    ?.flatMap((one) => one.runs)
    .find((run) => run.id === revision.runId)
    ?.groups.find((group) =>
      group.members.some((one) => one.user_id === revision.requestedBy),
    )?.repo_url;

function Row({
  revision,
  title,
  repo,
  children,
}: {
  revision: Revision;
  title?: string;
  repo?: string | null;
  /** After the title. */
  children?: ReactNode;
}) {
  return (
    <li className="px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="font-medium wrap-break-word">{title}</span>
        {children}
        {repo && (
          <span className="max-sm:order-last max-sm:w-full">
            <RepoLink url={repo} />
          </span>
        )}
        <span
          className={`${PILL} ml-auto ${revision.answeredAt ? STATE_TONE.Publicada : STATE_TONE.Programada}`}
        >
          {revision.answeredAt ? "Respondido" : "Pendiente"}
        </span>
      </div>
      <Request revision={revision} />
      {revision.answeredAt && (
        <div className="mt-2 border-l-2 border-lilac-300 pl-3">
          <p className="text-xs text-ink-muted">
            Respuesta · {formatDue(revision.answeredAt)}
          </p>
          <p className="whitespace-pre-line wrap-break-word">
            {revision.answer}
          </p>
        </div>
      )}
    </li>
  );
}

function Request({ revision }: { revision: Revision }) {
  return (
    <div className="mt-1">
      <p className="text-xs text-ink-muted">
        {revision.requestedByName} · {formatDue(revision.requestedAt)}
      </p>
      <p className="mt-1">{revision.reason}</p>
      {revision.comment && (
        <p className="whitespace-pre-line wrap-break-word text-ink-muted">
          {revision.comment}
        </p>
      )}
    </div>
  );
}

/** Dashboard › Revisiones: what waits for an answer, the oldest first, and what
 *  got one, the newest first. */
export function Inbox({ offerings }: { offerings: MyOffering[] }) {
  const courses = offerings.filter((one) => one.marks);
  const chosen = useCourse(courses);
  const [view, setView] = useState<"open" | "answered">("open");
  const activities = useQuery(activitiesQuery).data;
  const all = useQueries({
    queries: courses.map((one) => courseMarksQuery(one.offeringId)),
  });
  const error = all.find((one) => one.error)?.error;
  const shown = courses
    .flatMap((course, i) =>
      (all[i].data?.revisions ?? [])
        .filter((one) => !one.answeredAt === (view === "open"))
        .map((revision) => ({ course, revision, data: all[i].data! })),
    )
    .filter((one) => !chosen || one.course === chosen)
    .sort((a, b) =>
      view === "open"
        ? a.revision.requestedAt.localeCompare(b.revision.requestedAt)
        : b.revision.answeredAt!.localeCompare(a.revision.answeredAt!),
    );
  return (
    <div className="space-y-4">
      <section className={CARD}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <h1 className="text-xl font-semibold">Revisiones</h1>
          <CourseFilter courses={courses} />
          <div className="sm:ml-auto">
            <Toggle
              label="Ver"
              hideLabel
              options={[
                { value: "open", label: "Pendientes" },
                { value: "answered", label: "Respondidas" },
              ]}
              value={view}
              onChange={setView}
            />
          </div>
        </div>
        {error && <Problem error={error} />}
        {all.every((one) => one.data) && shown.length === 0 && (
          <p className="mt-4 text-sm text-ink-muted">
            {view === "open"
              ? "No hay pedidos pendientes."
              : "No hay pedidos respondidos."}
          </p>
        )}
        {view === "answered" && shown.length > 0 && (
          <ul className={ROWS}>
            {shown.map(({ course, revision, data }) => (
              <Row
                key={revision.id}
                revision={revision}
                repo={repoOf(activities, revision)}
                title={
                  data.activities.find(({ runId }) => runId === revision.runId)
                    ?.title
                }
              >
                <span className="text-ink-muted">
                  {rotationName(course)} ·{" "}
                  {data.students
                    .filter((one) => revision.students.includes(one.id))
                    .map(surnameFirst)
                    .join(" · ")}
                </span>
              </Row>
            ))}
          </ul>
        )}
      </section>
      {view === "open" &&
        shown.map((one) => <Pending key={one.revision.id} {...one} />)}
    </div>
  );
}

function Pending({
  course,
  revision,
  data,
}: {
  course: MyOffering;
  revision: Revision;
  data: CourseMarks;
}) {
  const activity = data.activities.find((one) => one.runId === revision.runId)!;
  const registry = useQuery(activitiesQuery).data?.find(
    (one) => one.id === activity.activityId,
  );
  const exam = useQuery(examsQuery).data?.has(activity.activityId);
  const run = registry?.runs.find((one) => one.id === revision.runId);
  const group = run?.groups.find((one) =>
    one.members.some((member) => member.user_id === revision.requestedBy),
  );
  const [answer, setAnswer] = useState("");
  const send = useAnswerRevision(course.offeringId, revision.id);
  const save = (event: FormEvent) => {
    event.preventDefault();
    send.mutate(answer.trim());
  };
  return (
    <section className={`${CARD} text-sm`}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <h2 className="min-w-0 text-lg font-semibold wrap-break-word">
          <Link
            to={`../actividades/${activity.activityId}/cursos/${activity.runId}/notas`}
            relative="path"
            className="hover:underline"
          >
            {activity.title}
          </Link>
        </h2>
        <span className="text-ink-muted">{rotationName(course)}</span>
        {group && <Repo group={group} gives={registry!.resources.length > 0} />}
      </div>
      <Request revision={revision} />
      {run && (
        <ul className={ROWS}>
          {data.students
            .filter((one) => revision.students.includes(one.id))
            .map((student) => {
              const mark = student.marks.find(
                (one) => one.runId === activity.runId,
              );
              return (
                <MarkRow
                  key={student.id}
                  run={run}
                  student={student}
                  type={activity.type}
                  exam={
                    exam ? (activity.covers ? "retake" : "first") : undefined
                  }
                  before={mark && { ...mark, studentId: student.id }}
                >
                  <Link
                    to={`../notas/${segment(course)}/${student.id}`}
                    relative="path"
                    aria-label={`Notas de ${surnameFirst(student)}`}
                    className="text-lilac-700 hover:underline"
                  >
                    Notas
                  </Link>
                </MarkRow>
              );
            })}
        </ul>
      )}
      <form onSubmit={save} className="mt-4 space-y-3">
        <label className="block font-medium">
          Respuesta
          <textarea
            rows={2}
            maxLength={2000}
            required
            value={answer}
            onChange={(event) => setAnswer(event.target.value)}
            className={FIELD}
          />
        </label>
        {send.error && <Problem error={send.error} />}
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={send.isPending || !answer.trim()}
            className={PRIMARY}
          >
            Responder
          </button>
        </div>
      </form>
    </section>
  );
}
