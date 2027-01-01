import { useQuery } from "@tanstack/react-query";
import { Fragment, useState } from "react";
import { useSearchParams, type RouteObject } from "react-router";
import { BLOCKS, blockTime } from "../activities/dates.ts";
import { CARD } from "../activities/page.tsx";
import { timetableQuery } from "../api/queries.ts";
import type { ClassSlot } from "../api/types.ts";
import { trackTone } from "../grades.ts";
import { Problem } from "../problem.tsx";
import type { Handle } from "../shell/nav.ts";
import { Toggle } from "../toggle.tsx";
import {
  at,
  classDetail,
  className,
  currentHalf,
  DAYS,
  inHalf,
  ofCourse,
  schoolDay,
  type Day,
  type Half,
} from "./timetable.ts";

/** Lunch is before this one. */
const AFTERNOON = 4;

/** Horario (F61): the caller's own week, or any course's:
 *  `/horario?curso=NR5A&cuatrimestre=second`. */
function Horario() {
  const { data, error } = useQuery(timetableQuery);
  const [params, setParams] = useSearchParams();
  const now = new Date();
  const today = schoolDay(now);
  const [day, setDay] = useState<Day>(today.day);
  if (error) return <Problem error={error} />;
  if (!data) return null;

  const set = (key: string, value: string) =>
    setParams(
      (before) => {
        if (value) before.set(key, value);
        else before.delete(key);
        return before;
      },
      { replace: true },
    );
  const courses = [...new Set(data.flatMap((one) => one.courseNames))].sort();
  const own = data.filter((one) => one.mine);
  const asked = courses.find((one) => one === params.get("curso"));
  const course = asked ?? (own.length ? "" : (courses[0] ?? ""));
  const chosen = params.get("cuatrimestre");
  const half: Half =
    chosen === "first" || chosen === "second" ? chosen : currentHalf(now);
  // Another's week says who teaches, also where the caller does.
  const slots = course
    ? ofCourse(inHalf(data, half), course).map((one) => ({
        ...one,
        mine: null,
      }))
    : inHalf(own, half);

  return (
    <section className={CARD}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <h1 className="text-xl font-semibold">Horario</h1>
        {courses.length > 0 && (
          <select
            aria-label="Curso"
            value={course}
            onChange={(event) => set("curso", event.target.value)}
            className="rounded-xl border border-line bg-canvas px-4 py-2.5 text-sm text-ink"
          >
            {own.length > 0 && <option value="">Mi horario</option>}
            {courses.map((one) => (
              <option key={one} value={one}>
                {one.slice(-2)}
              </option>
            ))}
          </select>
        )}
        {data.some((one) => one.termKind !== "full") && (
          <div className="basis-full sm:ml-auto sm:basis-auto">
            <Toggle
              label="Cuatrimestre"
              hideLabel
              options={[
                { value: "first", label: "1º cuatrimestre" },
                { value: "second", label: "2º cuatrimestre" },
              ]}
              value={half}
              onChange={(value) => set("cuatrimestre", value)}
            />
          </div>
        )}
      </div>
      {slots.length === 0 ? (
        <p className="mt-6 text-sm text-ink-muted">No hay clases.</p>
      ) : (
        <>
          <div className="mt-4 sm:hidden">
            <OneDay slots={slots} day={day} setDay={setDay} />
          </div>
          <div className="mt-6 hidden overflow-x-auto sm:block">
            <Week slots={slots} today={today.isToday ? today.day : null} />
          </div>
        </>
      )}
    </section>
  );
}

function Week({ slots, today }: { slots: ClassSlot[]; today: Day | null }) {
  return (
    <table className="w-full min-w-[44rem] table-fixed border-separate border-spacing-1">
      <thead>
        <tr>
          <th className="w-14">
            <span className="sr-only">Bloque</span>
          </th>
          {DAYS.map(({ value, label }) => (
            <th
              key={value}
              scope="col"
              aria-current={value === today ? "date" : undefined}
              className="rounded-lg py-1.5 text-sm font-semibold text-ink-muted aria-[current=date]:bg-onyx aria-[current=date]:text-white"
            >
              {label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {BLOCKS.map((start, index) => (
          <Fragment key={start}>
            {index + 1 === AFTERNOON && (
              <tr aria-hidden>
                <td colSpan={DAYS.length + 1} className="h-4" />
              </tr>
            )}
            <tr className="h-16">
              <th
                scope="row"
                className="pr-2 text-right align-top text-xs font-normal text-ink-muted tabular-nums"
              >
                <span className="block text-sm font-semibold text-ink">
                  {start}
                </span>
                {blockTime(start, "end")}
              </th>
              {DAYS.map(({ value }) => (
                // A height, so what is inside can fill it.
                <td key={value} className="h-px rounded-xl bg-canvas align-top">
                  <Classes slots={at(slots, value, index + 1)} />
                </td>
              ))}
            </tr>
          </Fragment>
        ))}
      </tbody>
    </table>
  );
}

function OneDay({
  slots,
  day,
  setDay,
}: {
  slots: ClassSlot[];
  day: Day;
  setDay: (day: Day) => void;
}) {
  return (
    <>
      <Toggle
        label="Día"
        hideLabel
        options={DAYS.map(({ value, label }) => ({
          value,
          label: label.slice(0, 3),
        }))}
        value={day}
        onChange={setDay}
      />
      <ol className="mt-4 space-y-2">
        {BLOCKS.map((start, index) => (
          <li
            key={start}
            className={`flex min-h-16 gap-3 ${index + 1 === AFTERNOON ? "mt-6" : ""}`}
          >
            <span className="w-11 shrink-0 text-right text-xs text-ink-muted tabular-nums">
              <span className="block text-sm font-semibold text-ink">
                {start}
              </span>
              {blockTime(start, "end")}
            </span>
            <div className="min-w-0 flex-1 rounded-xl bg-canvas">
              <Classes slots={at(slots, day, index + 1)} />
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}

function Classes({ slots }: { slots: ClassSlot[] }) {
  return (
    <div className="flex h-full flex-col gap-1">
      {slots.map((one) => (
        <div
          key={one.offeringId}
          className={`flex-1 rounded-xl px-3 py-2 wrap-break-word ${one.subjectName === "Proyecto" ? "bg-line text-ink" : trackTone(one.subjectName)}`}
        >
          <p className="text-sm leading-tight font-semibold">
            {className(one)}
          </p>
          <p className="mt-0.5 text-xs leading-tight">{classDetail(one)}</p>
        </div>
      ))}
    </div>
  );
}

export const horarioRoutes: RouteObject[] = [
  {
    path: "horario",
    handle: { area: "horario" } satisfies Handle,
    element: <Horario />,
  },
];
