import { BOX } from "./ui.ts";

/** A day and its time. Clearing the day clears both. */
export function DateField({
  label,
  value,
  onChange,
  startTime = "23:59",
  required = false,
  min,
}: {
  label: string;
  /** `2027-05-07T23:59`, or empty. */
  value: string;
  onChange: (value: string) => void;
  /** The time a newly picked day gets. */
  startTime?: string;
  required?: boolean;
  min?: string;
}) {
  const [day = "", time = ""] = value.split("T");
  return (
    <div role="group" aria-label={label} className="flex gap-2">
      <input
        type="date"
        aria-label="Día"
        value={day}
        min={min}
        max="2099-12-31"
        required={required}
        onChange={(event) =>
          onChange(
            event.target.value && `${event.target.value}T${time || startTime}`,
          )
        }
        className={`${BOX} w-36 px-3!`}
      />
      {day && (
        <input
          type="time"
          aria-label="Hora"
          value={time}
          required
          onChange={(event) => onChange(`${day}T${event.target.value}`)}
          className={`${BOX} w-32 px-3!`}
        />
      )}
    </div>
  );
}
