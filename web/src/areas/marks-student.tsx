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
import { formatMark, parseMark } from "../activities/mark.ts";
import { CARD, LINK } from "../activities/page.tsx";
import { ROWS } from "../activities/teams.tsx";
import { FIELD, PRIMARY, SECONDARY } from "../activities/ui.ts";
import { surnameFirst } from "../activities/versions.ts";
import { ConfirmButton } from "../confirm.tsx";
import { segment } from "../course-filter.tsx";
import { rotationName } from "../labels.ts";
import { Picks } from "../picks.tsx";
import { Panel } from "../panel.tsx";
import { Problem } from "../problem.tsx";
import {
  Activities,
  byHand,
  LISTS,
  sits,
  Summary,
  Tile,
} from "./marks-summary.tsx";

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
  return (
    <>
      <section className={CARD}>
        <h1 className="text-xl font-semibold wrap-break-word">
          {surnameFirst(student)}
        </h1>
        <p className="text-sm text-ink-muted">
          {rotationName(course)}
          {!student.enrolled && " · Ya no cursa"}
        </p>
      </section>
      <Summary student={student} />
      <div className={LISTS}>
        <Activities
          activities={data.activities.filter((one) => sits(one, student))}
          student={student}
          linkOf={(one) =>
            `../actividades/${one.activityId}/cursos/${one.runId}/notas`
          }
          revisions={data.revisions}
        />
        <Redos data={data} student={student} offeringId={course.offeringId} />
      </div>
    </>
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

  const coverable = data.activities.filter((one) => !one.covers);

  if (coverable.length === 0) return null;
  return (
    <Panel title="Recuperatorios">
      <ul className={ROWS}>
        {student.redos.filter(byHand).map((redo) => (
          <li key={redo.id} className="px-4 py-3">
            {open === redo.id ? (
              <RedoForm
                redo={redo}
                activities={coverable}
                offeringId={offeringId}
                path={path}
                close={close}
              />
            ) : (
              <div className="flex items-center gap-4">
                <Tile value={redo.value} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    <span className="min-w-0 flex-1 basis-40 font-medium wrap-break-word">
                      {redo.title}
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
                    {redo.covers
                      .flatMap((one) => titleOf(one) ?? [])
                      .join(", ")}
                  </p>
                  {redo.feedback && (
                    <p className="mt-1 whitespace-pre-line text-ink-muted">
                      {redo.feedback}
                    </p>
                  )}
                </div>
              </div>
            )}
          </li>
        ))}
        {open === "new" && (
          <li className="px-4 py-3">
            <RedoForm
              activities={coverable}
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
    </Panel>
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
      <Picks
        legend="Actividades que recupera"
        missing="Elegí al menos una actividad."
        options={activities.map((one) => ({ id: one.runId, label: one.title }))}
        value={covers}
        onChange={setCovers}
      />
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
