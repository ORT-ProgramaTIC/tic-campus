import { useId } from "react";

/**
 * One choice among a few: a single track of equal boxes, the chosen one
 * filled. Radios underneath, so arrows and screen readers work.
 */
export function Toggle<T extends string>({
  label,
  hideLabel = false,
  hint,
  options,
  value,
  onChange,
}: {
  label: string;
  /** For when the heading above already says it. */
  hideLabel?: boolean;
  hint?: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const name = useId();
  return (
    <fieldset>
      <legend className={hideLabel ? "sr-only" : "mb-1.5 text-sm font-medium"}>
        {label}
      </legend>
      {hint && <p className="mb-2 text-sm text-ink-muted">{hint}</p>}
      <div className="grid auto-cols-fr grid-flow-col overflow-hidden rounded-xl border border-line bg-canvas sm:inline-grid sm:auto-cols-[11rem]">
        {options.map((option) => (
          <label
            key={option.value}
            className="grid cursor-pointer place-items-center px-2 py-2.5 sm:px-5 text-center text-sm font-medium text-ink-muted transition-colors hover:text-ink has-checked:bg-lilac-300 has-checked:text-ink has-focus-visible:outline-2 has-focus-visible:-outline-offset-2"
          >
            <input
              type="radio"
              name={name}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
