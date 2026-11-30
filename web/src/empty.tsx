import type { ReactNode } from "react";

/** Where every section points until its screen exists. */
export function Empty({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <section className="rounded-3xl border border-line bg-card p-6">
      <h1 className="text-xl font-semibold">{title}</h1>
      <div className="mt-2 text-ink-muted">
        {children ?? "Todavía no hay nada acá."}
      </div>
    </section>
  );
}
