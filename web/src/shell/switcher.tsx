import { ChevronDown } from "lucide-react";
import { NavLink } from "react-router";
import { POPOVER } from "../panel.tsx";
import type { Local } from "./nav.ts";

/**
 * The title left of the tabs, and the menu of its siblings (my subjects). A native popover anchored with CSS anchor positioning, so it
 * closes on an outside click or Escape by itself. `id` because the desktop
 * bar and the mobile row each draw one.
 */
export function Switcher({
  switcher,
  id,
}: {
  switcher: NonNullable<Local["switcher"]>;
  id: string;
}) {
  const anchor = `--${id}`;
  if (switcher.options.length < 2) {
    return <span className="truncate font-semibold">{switcher.label}</span>;
  }
  return (
    <>
      <button
        type="button"
        popoverTarget={id}
        style={{ anchorName: anchor }}
        className="flex w-64 max-w-full shrink-0 items-center md:max-xl:w-44 justify-between gap-1.5 rounded-lg border border-lilac-300 bg-lilac-100 px-2.5 py-1 text-sm font-semibold text-lilac-700 transition-colors hover:bg-lilac-300 hover:text-ink"
      >
        <span className="truncate">{switcher.label}</span>
        <ChevronDown className="size-4 shrink-0" aria-hidden />
      </button>
      <div
        id={id}
        popover="auto"
        style={{
          positionAnchor: anchor,
          top: "anchor(bottom)",
          left: "anchor(left)",
        }}
        className={`${POPOVER} max-h-[70vh] w-64 overflow-y-auto bg-card p-2 text-ink`}
      >
        {switcher.options.map((option) => (
          <NavLink
            key={option.to}
            to={option.to}
            // Close on pick: navigation alone leaves an auto popover open.
            onClick={() => document.getElementById(id)?.hidePopover()}
            className="block rounded-xl px-3 py-2 text-sm hover:bg-lilac-50 aria-[current=page]:font-semibold"
          >
            {option.label}
          </NavLink>
        ))}
      </div>
    </>
  );
}
