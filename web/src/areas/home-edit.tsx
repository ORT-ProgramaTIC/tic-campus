import { useQuery } from "@tanstack/react-query";
import { Eye, EyeOff, Pencil, X } from "lucide-react";
import { useRef, useState } from "react";
import { useRevalidator } from "react-router";
import { formatDue } from "../activities/dates.ts";
import { articlesQuery, useSetSection } from "../api/queries.ts";
import type { HomeArticle, ResolvedOffering } from "../api/types.ts";
import { CourseMenu, STATE_ICON } from "../articles/course-chip.tsx";
import { stateIn } from "../articles/state.ts";
import { rotationName } from "../labels.ts";
import { Problem } from "../problem.tsx";

/** A course's page while its teacher edits it, on the page itself. */

/** The tabs a course can do without. Notas has its switch in the Dashboard. */
const OPTIONAL = [
  { section: "program", label: "Programa" },
  { section: "links", label: "Material" },
] as const;

/** Stronger than the tags': these are read at a glance, down a whole page. */
const TONE = {
  Borrador: "bg-gray-200 text-gray-700",
  Programado: "bg-amber-200 text-amber-900",
  Publicado: "bg-emerald-200 text-emerald-900",
};

export function EditTabs({ offering }: { offering: ResolvedOffering }) {
  const change = useSetSection(offering.offeringId);
  const { revalidate } = useRevalidator();
  return (
    <div className="rounded-3xl border border-line bg-card px-6 py-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="mr-2 font-semibold">Pestañas</h2>
        {OPTIONAL.map(({ section, label }) => {
          const on = offering.sections.includes(section);
          const Icon = on ? Eye : EyeOff;
          return (
            <button
              key={section}
              type="button"
              role="switch"
              aria-checked={on}
              disabled={change.isPending}
              onClick={() =>
                change.mutate(
                  { section, on: !on },
                  // The tabs above come from the route's data.
                  { onSuccess: () => void revalidate() },
                )
              }
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium hover:ring-1 hover:ring-current ${TONE[on ? "Publicado" : "Borrador"]}`}
            >
              <Icon className="size-4" aria-hidden />
              {label}
            </button>
          );
        })}
      </div>
      {change.error && <Problem error={change.error} />}
    </div>
  );
}

/** An article as its state here, which opens the menu that changes it. */
export function EditRow({
  article,
  offering,
}: {
  article: HomeArticle;
  offering: ResolvedOffering;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  // Each opening starts at the menu.
  const [opened, setOpened] = useState(0);
  const { data, error } = useQuery(articlesQuery(offering.subjectId));
  const found = data?.find((one) => one.slug === article.slug);
  const course = found?.courses.find(
    (one) => one.offeringId === offering.offeringId,
  );
  const state = stateIn(
    { published: found?.published ?? true },
    article.publishedAt,
    new Date(),
  );
  const Icon = STATE_ICON[state];
  const tags = [
    article.activityId && "Actividad",
    article.isNew && "Nuevo",
    article.optional && "Opcional",
  ].filter(Boolean);
  return (
    <>
      <button
        type="button"
        disabled={!course}
        onClick={() => {
          setOpened(opened + 1);
          dialog.current?.showModal();
        }}
        className="flex w-full cursor-pointer items-center gap-4 px-6 py-4 text-left hover:bg-lilac-50"
      >
        <span
          className={`grid size-11 shrink-0 place-items-center rounded-xl ${TONE[state]}`}
        >
          <Icon className="size-5" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium wrap-break-word">
            {article.title}
          </span>
          <span className="block text-sm text-ink-muted">
            {[
              state === "Programado"
                ? `${state}: ${formatDue(article.publishedAt!)}`
                : state,
              ...tags,
            ].join(" · ")}
          </span>
        </span>
        <Pencil className="size-4 shrink-0 text-ink-muted" aria-hidden />
      </button>
      {error && <Problem error={error} />}
      <dialog
        ref={dialog}
        closedby="any"
        aria-label={article.title}
        className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-3xl border border-line bg-card p-4 text-sm text-ink backdrop:bg-ink/40"
      >
        <div className="mb-3 flex items-start gap-3 px-2 pt-1">
          <h2 className="min-w-0 flex-1 text-lg font-semibold wrap-break-word">
            {article.title}
          </h2>
          <button
            type="button"
            aria-label="Cerrar"
            onClick={() => dialog.current?.close()}
            className="rounded-xl p-1.5 text-ink-muted hover:bg-lilac-50 hover:text-lilac-700"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>
        {opened > 0 && found && course && (
          <CourseMenu
            key={opened}
            article={found}
            course={course}
            name={rotationName(offering)}
            state={state}
            subjectId={offering.subjectId}
            close={() => dialog.current?.close()}
          />
        )}
      </dialog>
    </>
  );
}
