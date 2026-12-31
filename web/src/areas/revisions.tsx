import { useQueries, useQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { formatDue } from "../activities/dates.ts";
import { MarkRow } from "../activities/marking.tsx";
import { CARD, LINK } from "../activities/page.tsx";
import { PILL, Repo, ROWS } from "../activities/teams.tsx";
import { FIELD, PRIMARY, SECONDARY, STATE_TONE } from "../activities/ui.ts";
import { surnameFirst } from "../activities/versions.ts";
import {
  activitiesQuery,
  courseMarksQuery,
  myActivitiesQuery,
  useAnswerRevision,
  useAskRevision,
} from "../api/queries.ts";
import type {
  CourseMarks,
  MarkedActivity,
  MyOffering,
  Revision,
} from "../api/types.ts";
import { CourseFilter, segment, useCourse } from "../course-filter.tsx";
import { rotationName } from "../labels.ts";
import { Problem } from "../problem.tsx";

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

/** Under an activity, while it takes requests and has none open. */
export function AskRevision({
  offeringId,
  activity,
  revisions,
  studentId,
}: {
  offeringId: number;
  studentId: number;
  activity: MarkedActivity;
  /** The student's own, their team's included. */
  revisions: Revision[];
}) {
  const [open, setOpen] = useState(false);
  const until = activity.revisionsUntil;
  if (
    !activity.published ||
    !activity.revisions ||
    (until && new Date(until) < new Date()) ||
    revisions.some((one) => one.runId === activity.runId && !one.answeredAt)
  ) {
    return null;
  }
  if (open) {
    return (
      <AskForm
        offeringId={offeringId}
        runId={activity.runId}
        studentId={studentId}
        close={() => setOpen(false)}
      />
    );
  }
  return (
    <div className="mt-1 -ml-3 flex flex-wrap items-center gap-x-2">
      <button
        type="button"
        aria-label={`Pedir revisión de ${activity.title}`}
        onClick={() => setOpen(true)}
        className={LINK}
      >
        Pedir revisión
      </button>
      {until && (
        <span className="text-xs text-ink-muted max-sm:pl-3">
          Hasta: {formatDue(until)}
        </span>
      )}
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
    ask.mutate({ reason, comment: comment.trim() }, { onSuccess: close });
  };
  return (
    <form onSubmit={save} className="space-y-4 py-3">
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

/** A student's requests, the newest first, answered or not. */
export function Revisions({
  revisions,
  activities,
  studentId,
}: {
  revisions: Revision[];
  activities: MarkedActivity[];
  studentId: number;
}) {
  const mine = revisions.filter((one) => one.students.includes(studentId));
  if (mine.length === 0) return null;
  return (
    <section className={CARD}>
      <h2 className="text-lg font-semibold">Pedidos de revisión</h2>
      <ul className={ROWS}>
        {mine.toReversed().map((one) => (
          <li key={one.id} className="px-4 py-3">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="min-w-0 flex-1 basis-32 font-medium wrap-break-word">
                {activities.find(({ runId }) => runId === one.runId)?.title}
              </span>
              <span
                className={`${PILL} ${one.answeredAt ? STATE_TONE.Publicada : STATE_TONE.Programada}`}
              >
                {one.answeredAt ? "Respondido" : "Pendiente"}
              </span>
            </div>
            <Request revision={one} />
            {one.answeredAt && (
              <div className="mt-2 border-l-2 border-lilac-300 pl-3">
                <p className="text-xs text-ink-muted">
                  Respuesta · {formatDue(one.answeredAt)}
                </p>
                <p className="whitespace-pre-line wrap-break-word">
                  {one.answer}
                </p>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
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

/** Dashboard › Revisiones: what is waiting for an answer, the oldest first. */
export function Inbox({ offerings }: { offerings: MyOffering[] }) {
  const courses = offerings.filter((one) => one.marks);
  const chosen = useCourse(courses);
  const all = useQueries({
    queries: courses.map((one) => courseMarksQuery(one.offeringId)),
  });
  const error = all.find((one) => one.error)?.error;
  const pending = courses
    .flatMap((course, i) =>
      (all[i].data?.revisions ?? [])
        .filter((one) => !one.answeredAt)
        .map((revision) => ({ course, revision, data: all[i].data! })),
    )
    .filter((one) => !chosen || one.course === chosen)
    .sort((a, b) =>
      a.revision.requestedAt.localeCompare(b.revision.requestedAt),
    );
  return (
    <div className="space-y-4">
      <section className={CARD}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <h1 className="text-xl font-semibold">Revisiones</h1>
          <CourseFilter courses={courses} />
        </div>
        {error && <Problem error={error} />}
        {all.every((one) => one.data) && pending.length === 0 && (
          <p className="mt-4 text-sm text-ink-muted">
            No hay pedidos pendientes.
          </p>
        )}
      </section>
      {pending.map((one) => (
        <Pending key={one.revision.id} {...one} />
      ))}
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
