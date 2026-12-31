import { ChevronDown } from "lucide-react";
import { useState, type FormEvent } from "react";
import { DateField } from "../activities/date-field.tsx";
import { toInstant, today, toLocal } from "../activities/dates.ts";
import { PRIMARY, STATE_TONE } from "../activities/ui.ts";
import { useActivityChange, useArticlesChange } from "../api/queries.ts";
import type { Article, ArticleCourse } from "../api/types.ts";
import { Problem } from "../problem.tsx";
import type { stateIn } from "./state.ts";

const ITEM =
  "flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-lilac-50 disabled:opacity-60";

/** A course and its state; in the caller's own, a menu to publish the article
 *  there and to mark it. */
export function CourseChip({
  article,
  course,
  name,
  state,
  subjectId,
}: {
  article: Article;
  course: ArticleCourse;
  name: string;
  state: ReturnType<typeof stateIn>;
  /** Null for a course of somebody else's. */
  subjectId: number | null;
}) {
  const change = useArticlesChange(subjectId ?? 0);
  const run = useActivityChange();
  const pending = change.isPending || run.isPending;
  const error = change.error ?? run.error;
  // The date being typed; null while it is not.
  const [at, setAt] = useState<string | null>(null);
  // As pressed, until the list is read again.
  const now = {
    ...course,
    ...(change.isPending ? (change.variables.body as object) : {}),
  };
  const text = [
    name,
    state,
    now.isNew && "Nuevo",
    now.optional && "Opcional",
  ].filter(Boolean);
  const chip = `inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 ${STATE_TONE[state]}`;
  if (subjectId === null)
    return <span className={chip}>{text.join(" · ")}</span>;

  const id = `curso-${article.id}-${course.offeringId}`;
  const set = (body: object) =>
    change.mutate({
      method: "PATCH",
      path: `${article.id}/courses/${course.offeringId}`,
      body,
    });
  const publish = (publishedAt: string | null) => {
    const done = {
      onSuccess: () => document.getElementById(id)?.hidePopover(),
    };
    if (course.runId)
      run.mutate(
        {
          method: "PATCH",
          path: `/activity-runs/${course.runId}`,
          body: { published_at: publishedAt },
        },
        done,
      );
    else
      change.mutate(
        {
          method: "PATCH",
          path: `${article.id}/courses/${course.offeringId}`,
          body: { publishedAt },
        },
        done,
      );
  };
  const schedule = (event: FormEvent) => {
    event.preventDefault();
    publish(toInstant(at!));
  };
  // An activity its students can see is not taken back (tic-registry F5).
  const dated = !(course.runId && state === "Publicado");

  return (
    <>
      <button
        type="button"
        popoverTarget={id}
        style={{ anchorName: `--${id}` }}
        className={`${chip} hover:ring-1 hover:ring-current`}
      >
        {text.join(" · ")}
        <ChevronDown className="size-3" aria-hidden />
      </button>
      <div
        id={id}
        popover="auto"
        onToggle={(event) => event.newState === "closed" && setAt(null)}
        style={{
          positionAnchor: `--${id}`,
          top: "anchor(bottom)",
          left: "anchor(left)",
          positionTryFallbacks: "flip-inline, flip-block",
        }}
        className={`m-0 mt-1 max-w-[calc(100vw-1rem)] rounded-2xl border border-line bg-card p-2 text-sm font-normal text-ink shadow-lg ${at === null ? "w-52" : "max-sm:left-2! max-sm:right-2! max-sm:w-auto sm:w-96"}`}
      >
        {at === null ? (
          <>
            {dated && (
              <div className="mb-2 border-b border-line pb-2">
                {state !== "Publicado" && (
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => publish(new Date().toISOString())}
                    className={ITEM}
                  >
                    Publicar ahora
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    setAt(
                      state === "Programado" ? toLocal(course.publishedAt) : "",
                    )
                  }
                  className={ITEM}
                >
                  {state === "Programado" ? "Cambiar fecha" : "Programar fecha"}
                </button>
                {state !== "Borrador" && (
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => publish(null)}
                    className={ITEM}
                  >
                    Volver a borrador
                  </button>
                )}
              </div>
            )}
            {(
              [
                ["isNew", "Nuevo"],
                ["optional", "Opcional"],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className={ITEM}>
                <input
                  type="checkbox"
                  checked={now[key]}
                  disabled={pending}
                  onChange={(event) => set({ [key]: event.target.checked })}
                  className="size-4 accent-lilac-700"
                />
                {label}
              </label>
            ))}
          </>
        ) : (
          <form onSubmit={schedule} className="space-y-3 p-2">
            <p className="font-medium">Fecha de publicación</p>
            <DateField
              edge="start"
              label={`Fecha de publicación en ${name}`}
              value={at}
              onChange={setAt}
              required
              min={today()}
            />
            <button type="submit" disabled={pending} className={PRIMARY}>
              Programar
            </button>
          </form>
        )}
        {error && (
          <div className="p-2">
            <Problem error={error} />
          </div>
        )}
      </div>
    </>
  );
}
