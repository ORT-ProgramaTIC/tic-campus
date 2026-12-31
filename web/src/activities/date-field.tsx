import { useId, useState } from "react";
import { Toggle } from "../toggle.tsx";
import { BLOCKS, blockTime, type Edge } from "./dates.ts";
import { BOX } from "./ui.ts";

const END_OF_DAY = "23:59";

type Mode = "day" | "block" | "other";

/**
 * A day, then its time: a school block or any other. A deadline (`end`) falls
 * when the block ends, or at the end of the day; what opens (`start`), when
 * the block starts.
 */
export function DateField({
  label,
  edge,
  value,
  onChange,
  required = false,
  min,
}: {
  label: string;
  edge: Edge;
  /** `2027-05-07T23:59`, or empty. */
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  min?: string;
}) {
  const [day = "", time = ""] = value.split("T");
  const start = edge === "end" ? END_OF_DAY : blockTime(BLOCKS[0], edge);
  const modeOf = (at: string): Mode =>
    edge === "end" && at === END_OF_DAY
      ? "day"
      : BLOCKS.some((block) => blockTime(block, edge) === at)
        ? "block"
        : "other";
  // Its own state: a free time may happen to be a block's.
  const [mode, setMode] = useState(modeOf(time || start));

  const pickDay = (next: string) => {
    if (!day) setMode(modeOf(start));
    onChange(next && `${next}T${day ? time : start}`);
  };
  const pickMode = (next: Mode) => {
    setMode(next);
    if (next === "day") onChange(`${day}T${END_OF_DAY}`);
    // No block chosen yet: the radios below ask for one.
    if (next === "block" && modeOf(time) !== "block") onChange(`${day}T`);
  };

  return (
    <div role="group" aria-label={label} className="space-y-2.5">
      <input
        type="date"
        aria-label="Día"
        value={day}
        min={min}
        max="2099-12-31"
        required={required}
        onChange={(event) => pickDay(event.target.value)}
        className={`${BOX} w-40`}
      />
      {day && (
        <Toggle<Mode>
          label="Hora"
          hideLabel
          options={[
            ...(edge === "end"
              ? [{ value: "day" as const, label: "Fin del día" }]
              : []),
            { value: "block", label: "Bloque" },
            { value: "other", label: "Otra hora" },
          ]}
          value={mode}
          onChange={pickMode}
        />
      )}
      {day && mode === "block" && (
        <Blocks
          edge={edge}
          time={time}
          onPick={(at) => onChange(`${day}T${at}`)}
        />
      )}
      {day && mode === "other" && (
        <input
          type="time"
          aria-label="Hora"
          value={time}
          required
          onChange={(event) => onChange(`${day}T${event.target.value}`)}
          className={`${BOX} w-36`}
        />
      )}
    </div>
  );
}

function Blocks({
  edge,
  time,
  onPick,
}: {
  edge: Edge;
  time: string;
  onPick: (time: string) => void;
}) {
  const name = useId();
  return (
    <fieldset className="grid max-w-132 grid-cols-3 gap-2">
      <legend className="sr-only">Bloque</legend>
      {BLOCKS.map((block, i) => {
        const at = blockTime(block, edge);
        return (
          <label
            key={at}
            className="group cursor-pointer rounded-xl border border-line bg-card px-2 py-2 text-center text-sm font-medium transition-colors hover:border-lilac-300 has-checked:border-lilac-300 has-checked:bg-lilac-300 has-focus-visible:outline-2"
          >
            <input
              type="radio"
              name={name}
              required
              checked={at === time}
              onChange={() => onPick(at)}
              className="sr-only"
            />
            {i + 1}º bloque
            <span className="block font-normal text-ink-muted group-has-checked:text-ink">
              {edge === "end" ? "hasta" : "desde"} {at}
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}
