import type { ReactNode } from "react";

/** Some of a list, at least one. */
export function Picks({
  legend,
  hideLegend = false,
  missing,
  options,
  value,
  onChange,
}: {
  legend: string;
  hideLegend?: boolean;
  /** Said when nothing is ticked. */
  missing: string;
  options: { id: number; label: string; end?: ReactNode }[];
  value: number[];
  onChange: (value: number[]) => void;
}) {
  return (
    <fieldset className="min-w-0 text-sm">
      <legend className={hideLegend ? "sr-only" : "mb-1.5 font-medium"}>
        {legend}
      </legend>
      <ul className="divide-y divide-line rounded-xl border border-line">
        {options.map(({ id, label, end }, i) => (
          <li key={id}>
            <label className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5">
              <input
                type="checkbox"
                checked={value.includes(id)}
                onChange={(event) =>
                  onChange(
                    event.target.checked
                      ? [...value, id]
                      : value.filter((one) => one !== id),
                  )
                }
                ref={(input) =>
                  input?.setCustomValidity(
                    i === 0 && value.length === 0 ? missing : "",
                  )
                }
                className="size-4 accent-lilac-700"
              />
              <span className="min-w-0 flex-1 wrap-break-word">{label}</span>
              {end}
            </label>
          </li>
        ))}
      </ul>
    </fieldset>
  );
}
