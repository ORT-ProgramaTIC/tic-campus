import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { useState, type ReactNode } from "react";
import { today, toLocal } from "../activities/dates.ts";
import { BAR, FRAME } from "../panel.tsx";
import { monthDays, moveMonth } from "./due.ts";

// Calendar days, not instants.
const format = (options: Intl.DateTimeFormatOptions) => {
  const formatter = new Intl.DateTimeFormat("es-AR", {
    ...options,
    timeZone: "UTC",
  });
  return (day: string) => formatter.format(new Date(day));
};
const monthName = format({ month: "long", year: "numeric" });
const dayName = format({ weekday: "long", day: "numeric", month: "long" });

const WEEK = ["L", "M", "M", "J", "V", "S", "D"];

/** Inicio's month of due dates (F16), and the list of the day pressed, or of
 *  the whole month until one is. */
export function Calendar<T extends { run: { due_at: string | null } }>({
  items,
  row,
}: {
  items: T[];
  row: (item: T) => ReactNode;
}) {
  const now = today();
  const [month, setMonth] = useState(now.slice(0, 7));
  const [day, setDay] = useState<string | null>(null);
  const here = items
    .filter(({ run }) => toLocal(run.due_at).startsWith(month))
    .sort((a, b) => Date.parse(a.run.due_at!) - Date.parse(b.run.due_at!));
  const byDay = Map.groupBy(here, ({ run }) =>
    toLocal(run.due_at).slice(0, 10),
  );
  const shown = day ? (byDay.get(day) ?? []) : here;
  const move = (by: number) => {
    setMonth(moveMonth(month, by));
    setDay(null);
  };
  return (
    <section
      className={`${FRAME} flex grow basis-full flex-col lg:basis-[36rem]`}
    >
      <div className={`${BAR} flex-wrap`}>
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-mint-soft text-onyx">
          <CalendarDays className="size-4.5" aria-hidden />
        </span>
        <h2 className="flex-1">Calendario</h2>
        <div className="flex items-center text-sm font-medium max-sm:w-full max-sm:justify-between">
          <Arrow label="Mes anterior" icon={ChevronLeft} run={() => move(-1)} />
          <span aria-live="polite" className="w-32 text-center">
            {monthName(`${month}-01`)}
          </span>
          <Arrow
            label="Mes siguiente"
            icon={ChevronRight}
            run={() => move(1)}
          />
        </div>
      </div>
      <div className="grow sm:flex">
        <div className="grid shrink-0 grid-cols-7 content-start gap-1 p-4 text-center text-sm tabular-nums sm:w-80 sm:border-r sm:border-line">
          {WEEK.map((letter, n) => (
            <span
              key={n}
              aria-hidden
              className="py-1 text-xs font-medium text-ink-muted"
            >
              {letter}
            </span>
          ))}
          {monthDays(month).map((one, n) => {
            if (!one) return <span key={n} />;
            const due = byDay.get(one)?.length ?? 0;
            const box = `flex h-10 flex-col items-center justify-center rounded-xl ${one === now ? "bg-onyx font-semibold text-white" : ""}`;
            const number = Number(one.slice(8));
            if (due === 0)
              return (
                <span key={n} className={box}>
                  {number}
                </span>
              );
            return (
              <button
                key={n}
                type="button"
                aria-pressed={day === one}
                aria-label={`${dayName(one)}, ${due} ${due === 1 ? "entrega" : "entregas"}`}
                onClick={() => setDay(day === one ? null : one)}
                className={`${box} font-semibold ${
                  day === one
                    ? "bg-lilac-700! text-white"
                    : one === now
                      ? "hover:bg-onyx/80"
                      : "bg-lilac-100 text-lilac-700 hover:bg-lilac-300 hover:text-ink"
                }`}
              >
                {number}
                <span className="flex gap-0.5" aria-hidden>
                  {Array.from({ length: Math.min(due, 3) }, (_, dot) => (
                    <span
                      key={dot}
                      className="size-1 rounded-full bg-current"
                    />
                  ))}
                </span>
              </button>
            );
          })}
        </div>
        <div className="min-w-0 flex-1 max-sm:border-t max-sm:border-line">
          {shown.length === 0 ? (
            <p className="px-6 py-5 text-sm text-ink-muted">No hay entregas.</p>
          ) : (
            <ul className="max-h-80 overflow-y-auto py-2">{shown.map(row)}</ul>
          )}
        </div>
      </div>
    </section>
  );
}

const Arrow = ({
  label,
  icon: Icon,
  run,
}: {
  label: string;
  icon: typeof ChevronLeft;
  run: () => void;
}) => (
  <button
    type="button"
    aria-label={label}
    onClick={run}
    className="grid size-8 place-items-center rounded-lg text-lilac-300 hover:bg-white/15"
  >
    <Icon className="size-5" aria-hidden />
  </button>
);
