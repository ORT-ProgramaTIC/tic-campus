import type { ReactNode } from "react";

/** A card's black title bar, as the references have it. */
export const BAR =
  "flex items-center gap-3 bg-onyx px-6 py-3.5 text-lg font-semibold text-white";
export const FRAME =
  "overflow-hidden rounded-3xl border border-line bg-card min-w-0";

/** What opens from the header. White around the black, to show over a `BAR`. */
export const POPOVER =
  "m-0 mt-2 rounded-2xl border-2 border-onyx ring-2 ring-white shadow-2xl shadow-onyx/40";

export function Panel({
  title,
  end,
  children,
}: {
  title: string;
  /** At the bar's other end. */
  end?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className={FRAME}>
      <div className={BAR}>
        <h2 className="min-w-0 flex-1">{title}</h2>
        {end}
      </div>
      <div className="px-6 pt-2 pb-6">{children}</div>
    </section>
  );
}
