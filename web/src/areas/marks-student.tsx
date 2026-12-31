import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useParams } from "react-router";
import { courseMarksQuery, useCourseMarksChange } from "../api/queries.ts";
import type {
  CourseMarks,
  MarkedActivity,
  MyOffering,
  Redo,
  StudentMarks,
} from "../api/types.ts";
import { formatMark, markTone, parseMark } from "../activities/mark.ts";
import { CARD, LINK } from "../activities/page.tsx";
import { PILL, ROWS } from "../activities/teams.tsx";
import { FIELD, PRIMARY, SECONDARY, STATE_TONE } from "../activities/ui.ts";
import { surnameFirst } from "../activities/versions.ts";
import { ConfirmButton } from "../confirm.tsx";
import { segment } from "../course-filter.tsx";
import { rotationName } from "../labels.ts";
import { Problem } from "../problem.tsx";

/** One student's year in a course (F55): each mark, what they add up to, and
 *  their recuperatorios. */
export function StudentPage({ offerings }: { offerings: MyOffering[] }) {
  const params = useParams();
  const course = offerings.find(
    (one) => one.marks && segment(one) === params.course,
  );
  return (
    <div className="space-y-4">
      <Link
        to={`../notas${course ? `?curso=${segment(course)}` : ""}`}
        relative="route"
        className="inline-flex items-center gap-1.5 text-sm text-ink-muted hover:text-ink"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Notas
      </Link>
      {course ? (
        <Course
          key={`${course.offeringId}-${params.student}`}
          course={course}
          studentId={Number(params.student)}
        />
      ) : (
        <p className={`${CARD} text-sm text-ink-muted`}>
          Ese curso no lleva notas.
        </p>
      )}
    </div>
  );
}

const SECTIONS: { title: string; has: (one: MarkedActivity) => boolean }[] = [
  { title: "Actividades con nota", has: (one) => one.type === "numeric" },
  {
    title: "Actividades de clase",
    has: (one) => one.type === "done" && !one.compulsory,
  },
  { title: "Actividades obligatorias", has: (one) => one.compulsory },
];

function Course({
  course,
  studentId,
}: {
  course: MyOffering;
  studentId: number;
}) {
  const { data, error } = useQuery(courseMarksQuery(course.offeringId));
  if (error) return <Problem error={error} />;
  if (!data) return null;
  const student = data.students.find((one) => one.id === studentId);
  if (!student) {
    return (
      <p className={`${CARD} text-sm text-ink-muted`}>
        Esa persona no cursa la materia.
      </p>
    );
  }
  const { year } = student;
  const totals: [string, string][] = [
    [
      "De clase",
      year.total > 0 ? `${formatMark(year.done)}/${year.total}` : "—",
    ],
    ["Con nota", formatMark(year.marked) || "—"],
    ["Promedio", formatMark(year.average) || "—"],
  ];

  return (
    <>
      <section className={CARD}>
        <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
          <div className="min-w-0 flex-1 basis-48">
            <h1 className="text-xl font-semibold wrap-break-word">
              {surnameFirst(student)}
            </h1>
            <p className="text-sm text-ink-muted">
              {rotationName(course)}
              {!student.enrolled && " · Ya no cursa"}
            </p>
          </div>
          <dl className="flex flex-wrap items-end gap-x-6 gap-y-2 tabular-nums">
            {totals.map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs text-ink-muted">{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
            <div>
              <dt className="text-xs text-ink-muted">Final</dt>
              <dd
                className={`text-2xl leading-6 font-semibold ${markTone(year.final)}`}
              >
                {year.final ?? "—"}
              </dd>
            </div>
          </dl>
        </div>
      </section>
      {SECTIONS.map(({ title, has }) => {
        const activities = data.activities.filter(has);
        return (
          activities.length > 0 && (
            <section key={title} className={CARD}>
              <h2 className="text-lg font-semibold">{title}</h2>
              <ul className={ROWS}>
                {activities.map((one) => (
                  <ActivityRow
                    key={one.runId}
                    activity={one}
                    student={student}
                  />
                ))}
              </ul>
            </section>
          )
        );
      })}
      <Redos data={data} student={student} offeringId={course.offeringId} />
    </>
  );
}

function ActivityRow({
  activity,
  student,
}: {
  activity: MarkedActivity;
  student: StudentMarks;
}) {
  const mark = student.marks.find((one) => one.runId === activity.runId);
  const value = mark?.value ?? null;
  // Of two over the same one, the newest counts.
  const redo = student.redos.findLast((one) =>
    one.covers.includes(activity.runId),
  );
  const numeric = activity.type === "numeric";
  // What of it pulls the mark down, once it counts.
  const failed = redo
    ? redo.value < 6
    : numeric
      ? value !== null && value < 6
      : value === 0 || (value === null && activity.published);
  return (
    <li className="px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <Link
          to={`../actividades/${activity.activityId}/cursos/${activity.runId}/notas`}
          relative="route"
          className="min-w-0 flex-1 basis-32 font-medium wrap-break-word hover:underline"
        >
          {activity.title}
        </Link>
        <div className="flex gap-2 empty:hidden max-sm:order-last max-sm:w-full">
          {!activity.published && (
            <span className={`${PILL} ${STATE_TONE.Borrador}`}>
              Sin publicar
            </span>
          )}
          {redo && (
            <span className={`${PILL} bg-lilac-100 text-lilac-700`}>
              Recuperado: {formatMark(redo.value)}
            </span>
          )}
        </div>
        <span
          className={`text-right sm:w-24 tabular-nums ${
            failed
              ? "font-semibold text-red-600"
              : value === null
                ? "text-ink-muted"
                : "font-semibold"
          }`}
        >
          {value === null
            ? "Sin calificar"
            : numeric
              ? formatMark(value)
              : value === 1
                ? "Hecha"
                : "No hecha"}
        </span>
      </div>
      {mark?.feedback && (
        <p className="mt-1 whitespace-pre-line text-ink-muted">
          {mark.feedback}
        </p>
      )}
    </li>
  );
}

function Redos({
  data,
  student,
  offeringId,
}: {
  data: CourseMarks;
  student: StudentMarks;
  offeringId: number;
}) {
  // A recuperatorio's id, or "new".
  const [open, setOpen] = useState<string | null>(null);
  const change = useCourseMarksChange(offeringId);
  const path = `students/${student.id}/redos`;
  const close = () => setOpen(null);
  const titleOf = (runId: number) =>
    data.activities.find((one) => one.runId === runId)?.title;

  if (data.activities.length === 0) return null;
  return (
    <section className={CARD}>
      <h2 className="text-lg font-semibold">Recuperatorios</h2>
      <ul className={ROWS}>
        {student.redos.map((redo) => (
          <li key={redo.id} className="px-4 py-3">
            {open === redo.id ? (
              <RedoForm
                redo={redo}
                activities={data.activities}
                offeringId={offeringId}
                path={path}
                close={close}
              />
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span className="min-w-0 flex-1 basis-40 font-medium wrap-break-word">
                    {redo.title}
                  </span>
                  <span
                    className={`font-semibold tabular-nums ${redo.value < 6 ? "text-red-600" : ""}`}
                  >
                    {formatMark(redo.value)}
                  </span>
                  <div className="flex max-sm:w-full max-sm:justify-end">
                    <button
                      type="button"
                      aria-label={`Editar ${redo.title}`}
                      onClick={() => setOpen(redo.id)}
                      className={LINK}
                    >
                      Editar
                    </button>
                    <ConfirmButton
                      label="Borrar"
                      question={`¿Borrar ${redo.title}?`}
                      run={() =>
                        change.mutateAsync({
                          method: "DELETE",
                          path: `${path}/${redo.id}`,
                        })
                      }
                    />
                  </div>
                </div>
                <p className="mt-1 text-ink-muted">
                  {redo.covers.flatMap((one) => titleOf(one) ?? []).join(", ")}
                </p>
                {redo.feedback && (
                  <p className="mt-1 whitespace-pre-line text-ink-muted">
                    {redo.feedback}
                  </p>
                )}
              </>
            )}
          </li>
        ))}
        {open === "new" && (
          <li className="px-4 py-3">
            <RedoForm
              activities={data.activities}
              offeringId={offeringId}
              path={path}
              close={close}
            />
          </li>
        )}
      </ul>
      {open !== "new" && (
        <button
          type="button"
          onClick={() => setOpen("new")}
          className={`${LINK} mt-3`}
        >
          <Plus className="size-4" aria-hidden />
          Agregar recuperatorio
        </button>
      )}
    </section>
  );
}

function RedoForm({
  redo,
  activities,
  offeringId,
  path,
  close,
}: {
  redo?: Redo;
  activities: MarkedActivity[];
  offeringId: number;
  path: string;
  close: () => void;
}) {
  const [title, setTitle] = useState(redo?.title ?? "");
  const [typed, setTyped] = useState(formatMark(redo?.value ?? null));
  const [feedback, setFeedback] = useState(redo?.feedback ?? "");
  const [covers, setCovers] = useState(
    // One it covers may no longer carry a mark here.
    () =>
      redo?.covers.filter((run) =>
        activities.some((one) => one.runId === run),
      ) ?? [],
  );
  const change = useCourseMarksChange(offeringId);
  const value = parseMark(typed);
  const save = (event: FormEvent) => {
    event.preventDefault();
    if (typeof value !== "number") return;
    change.mutate(
      {
        method: redo ? "PUT" : "POST",
        path: redo ? `${path}/${redo.id}` : path,
        body: { title: title.trim(), value, feedback: feedback.trim(), covers },
      },
      { onSuccess: close },
    );
  };

  return (
    <form onSubmit={save} className="space-y-5 py-3">
      <div className="grid gap-5 sm:grid-cols-[1fr_8rem]">
        <label className="block font-medium">
          Nombre
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            required
            pattern=".*\S.*"
            maxLength={200}
            className={FIELD}
          />
        </label>
        <label className="block font-medium">
          Nota
          <input
            inputMode="decimal"
            maxLength={5}
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            ref={(input) =>
              input?.setCustomValidity(
                value === undefined ? "La nota va de 1 a 10." : "",
              )
            }
            required
            className={FIELD}
          />
        </label>
      </div>
      <fieldset className="min-w-0">
        <legend className="mb-1.5 font-medium">Actividades que recupera</legend>
        <ul className="divide-y divide-line rounded-xl border border-line">
          {activities.map(({ runId, title }, i) => (
            <li key={runId}>
              <label className="flex cursor-pointer items-center gap-3 px-4 py-2.5">
                <input
                  type="checkbox"
                  checked={covers.includes(runId)}
                  onChange={(event) =>
                    setCovers(
                      event.target.checked
                        ? [...covers, runId]
                        : covers.filter((one) => one !== runId),
                    )
                  }
                  ref={(input) =>
                    input?.setCustomValidity(
                      i === 0 && covers.length === 0
                        ? "Elegí al menos una actividad."
                        : "",
                    )
                  }
                  className="size-4 accent-lilac-700"
                />
                <span className="min-w-0 wrap-break-word">{title}</span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
      <label className="block font-medium">
        Comentario <span className="text-ink-muted">(opcional)</span>
        <textarea
          rows={2}
          maxLength={2000}
          value={feedback}
          onChange={(event) => setFeedback(event.target.value)}
          className={FIELD}
        />
      </label>
      {change.error && <Problem error={change.error} />}
      <div className="flex justify-end gap-3">
        <button type="button" onClick={close} className={SECONDARY}>
          Cancelar
        </button>
        <button type="submit" disabled={change.isPending} className={PRIMARY}>
          Guardar
        </button>
      </div>
    </form>
  );
}
