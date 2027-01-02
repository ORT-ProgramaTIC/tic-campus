import {
  ChevronDown,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  type LucideIcon,
  X,
} from "lucide-react";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router";
import { DateField } from "../activities/date-field.tsx";
import { toInstant, today, toLocal } from "../activities/dates.ts";
import { PublishInCourse } from "../activities/page.tsx";
import { PRIMARY, STATE_TONE } from "../activities/ui.ts";
import { useActivityChange, useArticlesChange } from "../api/queries.ts";
import type { Article, ArticleCourse, MyOffering } from "../api/types.ts";
import { Problem } from "../problem.tsx";
import type { stateIn } from "./state.ts";

const ITEM =
  "flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-lilac-50 disabled:opacity-60";

export const STATE_ICON = {
  Oculto: EyeOff,
  Programado: Clock,
  Publicado: Eye,
};

/** A button and the dialog it opens, whose contents start afresh each time. */
export function DialogButton({
  title,
  disabled,
  className,
  onOpen,
  onClose,
  contents,
  children,
}: {
  title: string;
  disabled?: boolean;
  className: string;
  onOpen?: () => void;
  onClose?: () => void;
  contents: (close: () => void) => ReactNode;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [opened, setOpened] = useState(0);
  const close = () => dialog.current?.close();
  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          setOpened(opened + 1);
          onOpen?.();
          dialog.current?.showModal();
        }}
        className={className}
      >
        {children}
      </button>
      <dialog
        ref={dialog}
        closedby="any"
        aria-label={title}
        onClose={onClose}
        className="m-auto w-[min(26rem,calc(100vw-2rem))] has-[form]:w-[min(38rem,calc(100vw-2rem))] rounded-3xl border border-line bg-card p-4 text-sm font-normal text-ink backdrop:bg-ink/40"
      >
        <div className="mb-3 flex items-start gap-3 px-2 pt-1">
          <h2 className="min-w-0 flex-1 text-lg font-semibold wrap-break-word">
            {title}
          </h2>
          <button
            type="button"
            aria-label="Cerrar"
            onClick={close}
            className="rounded-xl p-1.5 text-ink-muted hover:bg-lilac-50 hover:text-lilac-700"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>
        {opened > 0 && <div key={opened}>{contents(close)}</div>}
      </dialog>
    </>
  );
}

/** A course and its state; in the caller's own, a menu to publish the article
 *  there and to mark it. */
export function CourseChip({
  article,
  course,
  name,
  state,
  mine,
}: {
  article: Article;
  course: ArticleCourse;
  name: string;
  state: ReturnType<typeof stateIn>;
  /** Undefined for a course of somebody else's. */
  mine: MyOffering | undefined;
}) {
  // The form outlives the course being added: its marking is saved after that.
  const [adding, setAdding] = useState(false);
  // Each opening starts at the menu, not at a date left half typed.
  const [closed, setClosed] = useState(0);
  const text = [
    name,
    state,
    course.isNew && "Nuevo",
    course.optional && "Opcional",
  ].filter(Boolean);
  const chip = `inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 ${STATE_TONE[state]}`;
  if (!mine) return <span className={chip}>{text.join(" · ")}</span>;
  const button = `${chip} hover:ring-1 hover:ring-current`;
  const label = (
    <>
      {text.join(" · ")}
      <ChevronDown className="size-3" aria-hidden />
    </>
  );
  if (adding || (article.activityId && !course.runId))
    return (
      <DialogButton
        title={`${article.title} · ${name}`}
        className={button}
        onOpen={() => setAdding(true)}
        onClose={() => setAdding(false)}
        contents={(close) => (
          <div className="px-2">
            <PublishInCourse article={article} offering={mine} close={close} />
          </div>
        )}
      >
        {label}
      </DialogButton>
    );

  const id = `curso-${article.id}-${course.offeringId}`;
  return (
    <>
      <button
        type="button"
        popoverTarget={id}
        style={{ anchorName: `--${id}` }}
        className={button}
      >
        {label}
      </button>
      <div
        id={id}
        popover="auto"
        onToggle={(event) =>
          event.newState === "closed" && setClosed(closed + 1)
        }
        style={{
          positionAnchor: `--${id}`,
          top: "anchor(bottom)",
          left: "anchor(left)",
          positionTryFallbacks: "flip-inline, flip-block",
        }}
        className="m-0 mt-1 w-56 max-w-[calc(100vw-1rem)] rounded-2xl border border-line bg-card p-2 text-sm font-normal text-ink shadow-lg max-sm:has-[form]:left-2! max-sm:has-[form]:right-2! max-sm:has-[form]:w-auto sm:has-[form]:w-96"
      >
        <CourseMenu
          key={closed}
          article={article}
          course={course}
          name={name}
          state={state}
          subjectId={mine.subjectId}
          link={
            state === "Publicado"
              ? {
                  to: `${mine.path}/home/${article.slug}`,
                  label: "Ver en la materia",
                  Icon: ExternalLink,
                }
              : undefined
          }
          close={() => document.getElementById(id)?.hidePopover()}
        />
      </div>
    </>
  );
}

/** Publish an article in one course, now or later, take it back, and mark it. */
export function CourseMenu({
  article,
  course,
  name,
  state,
  subjectId,
  link,
  close,
}: {
  article: Article;
  course: ArticleCourse;
  name: string;
  state: ReturnType<typeof stateIn>;
  subjectId: number;
  /** Where else it is seen or edited. */
  link?: { to: string; label: string; Icon: LucideIcon };
  close: () => void;
}) {
  const change = useArticlesChange(subjectId);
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
  const path = `${article.id}/courses/${course.offeringId}`;
  const publish = (publishedAt: string | null) => {
    if (course.runId)
      run.mutate(
        {
          method: "PATCH",
          path: `/activity-runs/${course.runId}`,
          body: { published_at: publishedAt },
        },
        { onSuccess: close },
      );
    else
      change.mutate(
        { method: "PATCH", path, body: { publishedAt } },
        { onSuccess: close },
      );
  };
  const schedule = (event: FormEvent) => {
    event.preventDefault();
    publish(toInstant(at!));
  };
  const problem = error && (
    <div className="p-2">
      <Problem error={error} />
    </div>
  );

  if (at !== null)
    return (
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
        {problem}
      </form>
    );
  return (
    <>
      <div className="mb-2 border-b border-line pb-2">
        {link && (
          <Link to={link.to} className={ITEM}>
            <link.Icon className="size-4 text-lilac-700" aria-hidden />
            {link.label}
          </Link>
        )}
        {state !== "Publicado" && (
          <button
            type="button"
            disabled={pending}
            onClick={() => publish(new Date().toISOString())}
            className={ITEM}
          >
            <Eye className="size-4 text-emerald-700" aria-hidden />
            Publicar ahora
          </button>
        )}
        <button
          type="button"
          onClick={() =>
            setAt(state === "Programado" ? toLocal(course.publishedAt) : "")
          }
          className={ITEM}
        >
          <Clock className="size-4 text-amber-700" aria-hidden />
          {state === "Programado" ? "Cambiar fecha" : "Programar fecha"}
        </button>
        {state !== "Oculto" && (
          <button
            type="button"
            disabled={pending}
            onClick={() => publish(null)}
            className={ITEM}
          >
            <EyeOff className="size-4 text-gray-700" aria-hidden />
            Ocultar
          </button>
        )}
      </div>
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
            onChange={(event) =>
              change.mutate({
                method: "PATCH",
                path,
                body: { [key]: event.target.checked },
              })
            }
          />
          {label}
        </label>
      ))}
      {problem}
    </>
  );
}
