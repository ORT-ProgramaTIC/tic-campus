import { useQuery } from "@tanstack/react-query";
import { Check, ChevronRight, Ellipsis, X } from "lucide-react";
import { type ReactNode } from "react";
import { Link } from "react-router";
import { formatMark } from "../activities/mark.ts";
import { CARD } from "../activities/page.tsx";
import { PILL, ROWS } from "../activities/teams.tsx";
import { STATE_TONE } from "../activities/ui.ts";
import { ownMarksQuery } from "../api/queries.ts";
import type {
  CourseMarks,
  MarkedActivity,
  Redo,
  ResolvedOffering,
  Revision,
  StudentMarks,
} from "../api/types.ts";
import { Panel } from "../panel.tsx";
import { Problem } from "../problem.tsx";
import { AskRevision } from "./revisions.tsx";

/**
 * A student's year (F55), laid out as the 2026 campus did: the final with what
 * it takes, the average and its two parts, how much of each kind is done. The
 * student's own page and the teacher's of them.
 */

/** The cards under the summary; an odd last one takes the row. */
export const LISTS =
  "grid gap-4 lg:grid-cols-2 lg:*:last:odd:col-span-2 *:min-w-0";

/** A recuperatorio that is an exam is among the activities. */
export const byHand = (redo: Redo) => redo.runId === null;

export const sits = (
  { runId, students }: CourseMarks["activities"][number],
  student: StudentMarks,
) =>
  !students ||
  students.includes(student.id) ||
  student.marks.some((one) => one.runId === runId);

/** Materias › Notas. */
export function OwnMarksPage({ offering }: { offering: ResolvedOffering }) {
  const { data, error } = useQuery(ownMarksQuery(offering.offeringId));
  if (error) return <Problem error={error} />;
  if (!data) return <></>;
  const { student, activities, revisions } = data;
  if (!student) {
    return (
      <p className={`${CARD} mt-4 text-sm text-ink-muted`}>
        No cursás esta materia.
      </p>
    );
  }
  return (
    <div className="mt-4 space-y-4">
      <Summary student={student} />
      <div className={LISTS}>
        <Activities
          activities={activities}
          student={student}
          linkOf={({ activityId }) => {
            const article = offering.articles.find(
              (one) => one.activityId === activityId,
            );
            return article && `${offering.path}/home/${article.slug}`;
          }}
          revisions={revisions}
          below={(one) => (
            <AskRevision
              offeringId={offering.offeringId}
              activityId={one.activityId}
            />
          )}
          own
        />
        {student.redos.some(byHand) && (
          <Panel title="Recuperatorios">
            <ul className={ROWS}>
              {student.redos.filter(byHand).map((redo) => (
                <li key={redo.id} className="flex items-center gap-4 px-4 py-3">
                  <Tile value={redo.value} />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium wrap-break-word">{redo.title}</p>
                    <p className="text-ink-muted">
                      {activities
                        .filter((one) => redo.covers.includes(one.runId))
                        .map((one) => one.title)
                        .join(", ")}
                    </p>
                    {redo.feedback && (
                      <p className="mt-1 whitespace-pre-line text-ink-muted">
                        {redo.feedback}
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </div>
    </div>
  );
}

const verdict = (final: number | null) =>
  final === null ? "Sin calificar" : final >= 6 ? "Aprobado" : "En proceso";

/** The year's mark at a glance in the course's Home, which opens Notas. */
export function MarkGlance({ offering }: { offering: ResolvedOffering }) {
  const { data } = useQuery({
    ...ownMarksQuery(offering.offeringId),
    enabled: offering.can.seeOwnMarks && offering.sections.includes("marks"),
  });
  if (!data?.student) return null;
  const { final, average, passed, compulsory, done, total } = data.student.year;
  const facts = [
    average !== null && ["Promedio", formatMark(average)],
    passed.total > 0 && ["Con nota", `${passed.done}/${passed.total}`],
    total > 0 && ["De clase", `${formatMark(done)}/${total}`],
    compulsory.total > 0 && [
      "Obligatorias",
      `${compulsory.done}/${compulsory.total}`,
    ],
  ].filter((one) => one !== false);
  return (
    <Link
      to={`${offering.path}/notas`}
      className="flex items-center gap-4 rounded-3xl bg-onyx px-6 py-5 text-white hover:bg-onyx/90"
    >
      <span
        className={`grid size-16 shrink-0 place-items-center rounded-full border-4 text-2xl font-bold tabular-nums ${
          final === null
            ? "border-white/30"
            : final >= 6
              ? "border-emerald-400"
              : "border-red-400"
        }`}
      >
        {final ?? <Ellipsis className="size-6" aria-hidden />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm text-lilac-300">Nota parcial</span>
        <span className="block text-lg font-semibold">{verdict(final)}</span>
      </span>
      <span className="flex gap-8 max-md:hidden">
        {facts.map(([label, value]) => (
          <span key={label} className="flex flex-col-reverse">
            <span className="text-sm text-lilac-300">{label}</span>
            <span className="text-xl font-semibold tabular-nums">{value}</span>
          </span>
        ))}
      </span>
      <ChevronRight className="size-5 shrink-0 text-lilac-300" aria-hidden />
    </Link>
  );
}

export function Summary({ student }: { student: StudentMarks }) {
  const { year } = student;
  const { final, average, passed, compulsory } = year;
  // Null while nothing of it counts.
  const checks: [string, boolean | null][] = [
    [
      "Promedio mayor o igual a 6",
      average === null ? null : Math.round(average) >= 6,
    ],
    [
      "Actividades con nota aprobadas",
      passed.total ? passed.done === passed.total : null,
    ],
    [
      "Actividades obligatorias",
      compulsory.total ? compulsory.done === compulsory.total : null,
    ],
  ];
  const progress = [
    {
      label: "actividades de clase",
      done: year.done,
      total: year.total,
    },
    { label: "actividades con nota aprobadas", ...passed },
    { label: "actividades obligatorias", ...compulsory },
  ].filter((one) => one.total > 0);

  return (
    <div className="grid gap-4 *:min-w-0 lg:grid-cols-3">
      <div className="flex flex-col gap-4">
        <section
          className={`flex grow flex-col items-center justify-center rounded-3xl p-6 text-white ${
            final === null
              ? "bg-onyx"
              : final >= 6
                ? "bg-emerald-700"
                : "bg-red-600"
          }`}
        >
          {final === null ? (
            <Ellipsis className="size-16" aria-hidden />
          ) : (
            <span className="text-6xl font-bold tabular-nums">{final}</span>
          )}
          <h2 className="mt-1 text-lg font-semibold">{verdict(final)}</h2>
        </section>
        <ul className={`${CARD} space-y-3 text-sm`}>
          {checks.map(([label, ok]) => (
            <li key={label} className="flex items-center gap-3">
              <Mark ok={ok} />
              {label}
            </li>
          ))}
        </ul>
      </div>
      <div className="flex flex-col gap-4 lg:col-span-2">
        <Average student={student} />
        {progress.length > 0 && (
          <ul className="grid grow auto-rows-fr gap-4 sm:auto-cols-fr sm:grid-flow-col">
            {progress.map((one) => (
              <li
                key={one.label}
                className={`${CARD} flex items-center gap-4 sm:flex-col sm:justify-center sm:text-center`}
              >
                <Circle fraction={one.done / one.total} />
                <p className="text-sm text-ink-muted">
                  <span className="font-semibold text-ink">
                    {formatMark(one.done)}
                  </span>{" "}
                  de <span className="font-semibold text-ink">{one.total}</span>{" "}
                  {one.label}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/** A tick, a cross, or dots while there is neither. */
export function Mark({
  ok,
  large = false,
}: {
  ok: boolean | null;
  large?: boolean;
}) {
  const Icon = ok === null ? Ellipsis : ok ? Check : X;
  return (
    <span
      role="img"
      aria-label={ok === null ? "Todavía no" : ok ? "Sí" : "No"}
      className={`grid ${large ? "size-10" : "size-6"} shrink-0 place-items-center rounded-full text-white ${
        ok === null ? "bg-ink-muted" : ok ? "bg-emerald-700" : "bg-red-600"
      }`}
    >
      <Icon className={large ? "size-6" : "size-4"} aria-hidden />
    </span>
  );
}

function Circle({ fraction }: { fraction: number }) {
  return (
    <div className="relative grid size-20 shrink-0 place-items-center">
      <svg
        viewBox="0 0 160 160"
        className="absolute inset-0 -rotate-90 fill-none stroke-[16]"
        aria-hidden
      >
        <circle cx="80" cy="80" r="70" className="stroke-lilac-100" />
        {fraction > 0 && (
          <circle
            cx="80"
            cy="80"
            r="70"
            pathLength={100}
            strokeDasharray={`${fraction * 100} 100`}
            strokeLinecap="round"
            className="stroke-lilac-500"
          />
        )}
      </svg>
      <span className="text-sm font-semibold text-lilac-700 tabular-nums">
        {Math.round(fraction * 100)}%
      </span>
    </div>
  );
}

/** From 0 to 10, what each part puts into the average. */
function Average({ student }: { student: StudentMarks }) {
  const { average, parts } = student.year;
  const legend = [
    {
      label: "Actividades con nota",
      value: parts.marked,
      tone: "bg-lilac-500",
    },
    { label: "Actividades de clase", value: parts.done, tone: "bg-sky-400" },
  ];
  return (
    <Panel
      title="Nota promedio"
      end={
        <span className="text-2xl/7 tabular-nums">
          {formatMark(average) || "—"}
        </span>
      }
    >
      <div className="mt-4 px-2" aria-hidden>
        <div className="relative h-10">
          {SCALE.map((n) => (
            <span
              key={n}
              className="absolute inset-y-0 w-px bg-line"
              style={{ left: `${n * 10}%` }}
            />
          ))}
          <div
            className="absolute top-2.5 left-0 flex h-5 overflow-hidden rounded-full"
            style={{ width: `${(average ?? 0) * 10}%` }}
          >
            {legend.map(
              (one) =>
                !!one.value && (
                  <span
                    key={one.label}
                    className={one.tone}
                    style={{ flexGrow: one.value }}
                  />
                ),
            )}
          </div>
        </div>
        <div className="relative h-5 text-xs text-ink-muted tabular-nums">
          {SCALE.map((n) => (
            <span
              key={n}
              className="absolute -translate-x-1/2"
              style={{ left: `${n * 10}%` }}
            >
              {n}
            </span>
          ))}
        </div>
      </div>
      <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm">
        {legend.map((one) => (
          <div key={one.label} className="flex items-center gap-2">
            <span className={`size-3 rounded-full ${one.tone}`} aria-hidden />
            <dt className="text-ink-muted">{one.label}</dt>
            <dd className="font-semibold tabular-nums">
              {formatMark(one.value) || "—"}
            </dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}

const SCALE = Array.from({ length: 11 }, (_, n) => n);

const SECTIONS: { title: string; has: (one: MarkedActivity) => boolean }[] = [
  { title: "Actividades con nota", has: (one) => one.type === "numeric" },
  {
    title: "Actividades de clase",
    has: (one) => one.type === "done" && !one.compulsory,
  },
  { title: "Actividades obligatorias", has: (one) => one.compulsory },
];

/** A card per kind of activity there is. */
export function Activities({
  activities,
  student,
  linkOf,
  revisions,
  below,
  own = false,
}: {
  activities: MarkedActivity[];
  student: StudentMarks;
  linkOf: (activity: MarkedActivity) => string | undefined;
  revisions: Revision[];
  /** What goes under each one. */
  below?: (activity: MarkedActivity) => ReactNode;
  /** The student's own page, where one not published has just no mark yet. */
  own?: boolean;
}) {
  return SECTIONS.map(({ title, has }) => {
    const some = activities.filter(has);
    return (
      some.length > 0 && (
        <Panel key={title} title={title}>
          <ul className={ROWS}>
            {some.map((one) => (
              <ActivityRow
                key={one.runId}
                activity={one}
                student={student}
                to={linkOf(one)}
                own={own}
                inRevision={revisions.some(
                  (revision) =>
                    revision.runId === one.runId &&
                    !revision.answeredAt &&
                    revision.students.includes(student.id),
                )}
              >
                {below?.(one)}
              </ActivityRow>
            ))}
          </ul>
        </Panel>
      )
    );
  });
}

function ActivityRow({
  activity,
  student,
  to,
  own,
  inRevision,
  children,
}: {
  activity: MarkedActivity;
  student: StudentMarks;
  to: string | undefined;
  own: boolean;
  inRevision: boolean;
  children?: ReactNode;
}) {
  const mark = student.marks.find((one) => one.runId === activity.runId);
  const value = mark?.value ?? null;
  // Of two over the same one, the newest counts.
  const redo = student.redos.findLast((one) =>
    one.covers.includes(activity.runId),
  );
  const numeric = activity.type === "numeric";
  // Once its marks are out, a class one with nothing recorded is a cross.
  const ok = value === null ? (activity.published ? false : null) : value === 1;
  const before = mark?.absent
    ? "ausente"
    : numeric
      ? formatMark(value)
      : ok === null
        ? ""
        : ok
          ? "✓"
          : "✗";
  return (
    <li className="flex items-center gap-4 px-4 py-3">
      {redo ? (
        <Tile value={redo.value} />
      ) : mark?.absent ? (
        <Tile value="A" />
      ) : (
        <Tile value={numeric ? value : ok} />
      )}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="min-w-0 font-medium wrap-break-word">
            {to ? (
              <Link to={to} relative="route" className="hover:underline">
                {activity.title}
              </Link>
            ) : (
              activity.title
            )}
          </span>
          {!activity.published && !own && (
            <span className={`${PILL} ${STATE_TONE.Oculto}`}>Sin publicar</span>
          )}
          {inRevision && (
            <span className={`${PILL} ${STATE_TONE.Programada}`}>
              En revisión
            </span>
          )}
          {activity.covers && (
            <span className={`${PILL} bg-onyx text-white`}>Recuperatorio</span>
          )}
          {redo && (
            <span className={`${PILL} bg-lilac-100 text-lilac-700`}>
              Recuperado{before && `, antes ${before}`}
            </span>
          )}
        </div>
        {!redo &&
          (mark?.absent ? (
            <p className="text-red-600">Ausente</p>
          ) : (
            (numeric ? value : ok) === null && (
              <p className="text-ink-muted">Sin calificar</p>
            )
          ))}
        {mark?.feedback && (
          <p className="mt-0.5 whitespace-pre-line text-ink-muted">
            {mark.feedback}
          </p>
        )}
        {children}
      </div>
    </li>
  );
}

/** A mark in its colour: a number, a tick or a cross, "A" for absent. Null is
 *  not marked. */
export function Tile({ value }: { value: number | boolean | "A" | null }) {
  const good = typeof value === "number" ? value >= 6 : value === true;
  const Icon = value === null ? Ellipsis : value ? Check : X;
  return (
    <span
      className={`grid h-12 w-14 shrink-0 place-items-center rounded-xl text-xl font-bold tabular-nums ${
        value === null
          ? "bg-canvas text-ink-muted"
          : good
            ? "bg-emerald-700 text-white"
            : "bg-red-600 text-white"
      }`}
    >
      {typeof value === "number" ? (
        formatMark(value)
      ) : value === "A" ? (
        // The row says it in full.
        <span aria-hidden>A</span>
      ) : (
        <Icon
          className="size-6"
          {...(value === null
            ? { "aria-hidden": true }
            : { role: "img", "aria-label": value ? "Sí" : "No" })}
        />
      )}
    </span>
  );
}
