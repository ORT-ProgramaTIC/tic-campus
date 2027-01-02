import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Check, X } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { Link, useParams } from "react-router";
import {
  activitiesQuery,
  examsQuery,
  runMarksQuery,
  runStudentsQuery,
  usePublishRunMarks,
  useSaveRunMark,
} from "../api/queries.ts";
import type {
  Activity,
  ActivityRun,
  MyOffering,
  RunMark,
  RunMarks,
  RunStudent,
} from "../api/types.ts";
import { rotationName } from "../labels.ts";
import { Problem } from "../problem.tsx";
import { formatMark, parseMark } from "./mark.ts";
import { CARD } from "./page.tsx";
import { PILL, Repo, ROWS } from "./teams.tsx";
import { BOX, PRIMARY, SECONDARY, STATE_TONE } from "./ui.ts";
import { surnameFirst } from "./versions.ts";

/** One activity's marks in one course (F55), each saved as it is typed. */
export function MarkingPage({ offerings }: { offerings: MyOffering[] }) {
  const params = useParams();
  const { data, error } = useQuery(activitiesQuery);
  const activity = data?.find((one) => one.id === Number(params.activity));
  const run = activity?.runs.find((one) => one.id === Number(params.run));
  const course = offerings.find(
    (one) => one.offeringId === run?.offering_id && one.marks,
  );

  return (
    <div className="space-y-4">
      <Link
        to="../../.."
        relative="path"
        className="inline-flex items-center gap-1.5 text-sm text-ink-muted hover:text-ink"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {activity?.title ?? "Actividad"}
      </Link>
      {error && <Problem error={error} />}
      {data && !course && (
        <p className={`${CARD} text-sm text-ink-muted`}>
          Ese curso no lleva notas.
        </p>
      )}
      {activity && run && course && (
        <Marking key={run.id} activity={activity} run={run} course={course} />
      )}
    </div>
  );
}

function Marking({
  activity,
  run,
  course,
}: {
  activity: Activity;
  run: ActivityRun;
  course: MyOffering;
}) {
  const students = useQuery(runStudentsQuery(run.id));
  const marks = useQuery(runMarksQuery(run));
  const exams = useQuery(examsQuery);
  const publish = usePublishRunMarks(run);
  const error = students.error ?? marks.error ?? exams.error;
  if (error) return <Problem error={error} />;
  if (!students.data || !marks.data || !exams.data) return null;

  const { type, publishedAt, students: sitters } = marks.data;
  const covers = exams.data.get(activity.id);
  const markOf = new Map(marks.data.marks.map((one) => [one.studentId, one]));
  // One who left can only have the mark they had corrected.
  const people = students.data
    .filter(
      (one) =>
        markOf.has(one.id) ||
        (one.enrolled && (!sitters || sitters.includes(one.id))),
    )
    .sort((a, b) => surnameFirst(a).localeCompare(surnameFirst(b), "es"));
  const marked = people.filter((one) => {
    const mark = markOf.get(one.id);
    return mark && (mark.value !== null || mark.absent);
  });
  const givesRepo = activity.resources.length > 0;
  const groupOf = new Map(
    run.groups.flatMap((group) =>
      group.members.map((one) => [one.user_id, group] as const),
    ),
  );
  const row = (student: RunStudent, children?: ReactNode) => (
    <MarkRow
      key={student.id}
      run={run}
      student={student}
      type={type}
      exam={covers && (covers.length > 0 ? "retake" : "first")}
      before={markOf.get(student.id)}
    >
      {children}
    </MarkRow>
  );
  const alone = people.filter((one) => !groupOf.has(one.id));

  return (
    <>
      <section className={CARD}>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-3">
          <h1 className="min-w-0 text-xl font-semibold wrap-break-word">
            Notas de {rotationName(course)}
          </h1>
          <span
            className={`${PILL} ${publishedAt ? STATE_TONE.Publicada : STATE_TONE.Oculto}`}
          >
            {publishedAt ? "Publicadas" : "Sin publicar"}
          </span>
          <span className="text-sm text-ink-muted">
            {marked.length} de {people.length}
          </span>
          <button
            type="button"
            disabled={publish.isPending}
            onClick={() => publish.mutate(!publishedAt)}
            className={`ml-auto ${publishedAt ? SECONDARY : PRIMARY}`}
          >
            {publishedAt ? "Ocultar notas" : "Publicar notas"}
          </button>
        </div>
        {publish.error && <Problem error={publish.error} />}
        {activity.kind === "individual" && (
          <ul className={ROWS}>
            {people.map((one) => {
              const group = groupOf.get(one.id);
              return row(
                one,
                group && <Repo group={group} gives={givesRepo} />,
              );
            })}
          </ul>
        )}
      </section>
      {activity.kind === "team" &&
        run.groups.map((group) => {
          const members = people.filter((one) => groupOf.get(one.id) === group);
          return (
            members.length > 0 && (
              <section key={group.id} className={CARD}>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <h2 className="min-w-0 text-lg font-semibold wrap-break-word">
                    {group.label}
                  </h2>
                  <Repo group={group} gives={givesRepo} />
                </div>
                <ul className={ROWS}>{members.map((one) => row(one))}</ul>
              </section>
            )
          );
        })}
      {activity.kind === "team" && alone.length > 0 && (
        <section className={CARD}>
          <h2 className="text-lg font-semibold">Sin equipo</h2>
          <ul className={ROWS}>{alone.map((one) => row(one))}</ul>
        </section>
      )}
    </>
  );
}

/** Long enough to finish a "10" or a word. */
const PAUSE_MS = 800;

export function MarkRow({
  run,
  student,
  type,
  exam,
  before,
  children,
}: {
  run: ActivityRun;
  student: RunStudent;
  type: RunMarks["type"];
  /** One can be absent from it: a 1, or from a recuperatorio, no mark. */
  exam?: "first" | "retake";
  before?: RunMark;
  children?: ReactNode;
}) {
  const name = surnameFirst(student);
  const save = useSaveRunMark(run, student.id);
  const [typed, setTyped] = useState(formatMark(before?.value ?? null));
  const [value, setValue] = useState(before?.value ?? null);
  const [absent, setAbsent] = useState(before?.absent ?? false);
  const [feedback, setFeedback] = useState(before?.feedback ?? "");
  const waiting = useRef<{ timer: number; send: () => void }>(undefined);
  const wrong = type === "numeric" && parseMark(typed) === undefined;

  const flush = () => {
    window.clearTimeout(waiting.current?.timer);
    waiting.current?.send();
  };
  const change = (mark: Omit<RunMark, "studentId">, now = false) => {
    window.clearTimeout(waiting.current?.timer);
    const send = () => {
      waiting.current = undefined;
      save.mutate(mark);
    };
    waiting.current = { timer: window.setTimeout(send, PAUSE_MS), send };
    if (now) flush();
  };
  const retype = (text: string) => {
    setTyped(text);
    const mark = parseMark(text);
    if (mark === undefined) {
      // What was typed before it must not be saved in its place.
      window.clearTimeout(waiting.current?.timer);
      waiting.current = undefined;
      return;
    }
    setValue(mark);
    setAbsent(false);
    change({ value: mark, absent: false, feedback });
  };
  const miss = () => {
    const mark = absent || exam === "retake" ? null : 1;
    setAbsent(!absent);
    setValue(mark);
    setTyped(formatMark(mark));
    change({ value: mark, absent: !absent, feedback }, true);
  };

  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
      <div className="min-w-0 flex-1 basis-40 max-sm:basis-full">
        <p className="wrap-break-word">
          {name}
          {!student.enrolled && (
            <span className="ml-2 text-ink-muted">Ya no cursa</span>
          )}
        </p>
        {children}
      </div>
      {type === "numeric" ? (
        <input
          aria-label={`Nota de ${name}`}
          aria-invalid={wrong}
          inputMode="decimal"
          maxLength={5}
          value={typed}
          onChange={(event) => retype(event.target.value)}
          onBlur={flush}
          className={`${BOX} w-20 text-center aria-invalid:border-red-600`}
        />
      ) : (
        <Done
          name={name}
          value={value}
          onChange={(next) => {
            setValue(next);
            change({ value: next, absent: false, feedback }, true);
          }}
        />
      )}
      {exam && (
        <button
          type="button"
          aria-label={`${name}, ausente`}
          aria-pressed={absent}
          onClick={miss}
          className="rounded-xl border border-line bg-canvas px-4 py-2.5 text-sm font-medium text-ink-muted transition-colors hover:text-ink aria-pressed:border-lilac-300 aria-pressed:bg-lilac-300 aria-pressed:text-ink"
        >
          Ausente
        </button>
      )}
      <textarea
        aria-label={`Comentario para ${name}`}
        placeholder="Comentario"
        rows={1}
        maxLength={2000}
        value={feedback}
        onChange={(event) => {
          setFeedback(event.target.value);
          change({ value, absent, feedback: event.target.value });
        }}
        onBlur={flush}
        className={`${BOX} field-sizing-content min-w-0 resize-none flex-[2] basis-56`}
      />
      <span
        role="status"
        className={`w-20 text-xs ${wrong ? "text-red-600" : "text-ink-muted"}`}
      >
        {wrong
          ? "De 1 a 10"
          : save.isPending
            ? "Guardando…"
            : save.isSuccess && "Guardado"}
      </span>
      {save.error && (
        <div className="w-full">
          <Problem error={save.error} />
        </div>
      )}
    </li>
  );
}

/** `Toggle`'s look, but with neither chosen until somebody does: pressing the
 *  chosen one takes it back. */
function Done({
  name,
  value,
  onChange,
}: {
  name: string;
  value: number | null;
  onChange: (value: number | null) => void;
}) {
  return (
    <div
      role="group"
      aria-label={`Nota de ${name}`}
      className="grid w-56 grid-cols-2 overflow-hidden rounded-xl border border-line bg-canvas"
    >
      {[
        { mark: 1, label: "Sí", Icon: Check },
        { mark: 0, label: "No", Icon: X },
      ].map(({ mark, label, Icon }) => (
        <button
          key={mark}
          type="button"
          aria-label={label}
          aria-pressed={value === mark}
          onClick={() => onChange(value === mark ? null : mark)}
          className="grid place-items-center px-2 py-2.5 text-sm font-medium text-ink-muted transition-colors hover:text-ink aria-pressed:bg-lilac-300 aria-pressed:text-ink"
        >
          <Icon className="size-5" aria-hidden />
        </button>
      ))}
    </div>
  );
}
