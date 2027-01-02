import { ChevronDown } from "lucide-react";
import { NavLink } from "react-router";
import { POPOVER } from "../panel.tsx";
import type { Local } from "./nav.ts";

const ID = "switcher";
const ANCHOR = `--${ID}`;

/**
 * The page's subject, and the menu of its siblings (my subjects). A native
 * popover anchored with CSS anchor positioning, so it closes on an outside
 * click or Escape by itself.
 */
export function Switcher({ switcher }: { switcher: Local["switcher"] }) {
  const text =
    "min-w-0 text-left text-2xl font-bold tracking-tight wrap-break-word md:text-[1.75rem] md:leading-9";
  if (switcher.options.length < 2) {
    return <p className={text}>{switcher.label}</p>;
  }
  return (
    <>
      <button
        type="button"
        popoverTarget={ID}
        style={{ anchorName: ANCHOR }}
        className={`${text} flex max-w-full items-center gap-2 transition-colors hover:text-lilac-700`}
      >
        <span className="min-w-0">{switcher.label}</span>
        <ChevronDown className="size-5 shrink-0 text-lilac-500" aria-hidden />
      </button>
      <div
        id={ID}
        popover="auto"
        style={{
          positionAnchor: ANCHOR,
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
            onClick={() => document.getElementById(ID)?.hidePopover()}
            className="block rounded-xl px-3 py-2 text-sm hover:bg-lilac-50 aria-[current=page]:font-semibold"
          >
            {option.label}
          </NavLink>
        ))}
      </div>
    </>
  );
}
