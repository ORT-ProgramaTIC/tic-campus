import type { UseMutationResult } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Copy, Pencil, Plus } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useSearchParams } from "react-router";
import { CARD, LINK } from "./activities/page.tsx";
import { BOX, PRIMARY, SECONDARY } from "./activities/ui.ts";
import { ConfirmButton } from "./confirm.tsx";
import { ARROW, moved } from "./order.ts";
import { Problem } from "./problem.tsx";

interface Item {
  id: string;
  year: number;
  title: string;
}
/** What a form types: the rest is the list's. */
export type Typed<T> = Omit<T, "id" | "year">;

export interface FormProps<T> {
  /** Null for a new one. */
  item: T | null;
  pending: boolean;
  error: Error | null;
  close: () => void;
  onSave: (typed: Typed<T>) => void;
}

/** A subject's list for this school year, to order and edit in place; past
 *  years' only to look at, or to start this one from. */
export function YearList<T extends Item>({
  title,
  empty,
  add,
  items,
  current,
  save,
  remove,
  row,
  form: render,
}: {
  /** None where the page already has it. */
  title?: string;
  empty: string;
  add: string;
  /** Every year's, newest first. */
  items: T[];
  current: number;
  save: UseMutationResult<unknown, Error, (now: T[]) => (T | Typed<T>)[]>;
  remove: UseMutationResult<unknown, Error, string>;
  row: (item: T, at: number) => ReactNode;
  form: (props: FormProps<T>) => ReactNode;
}) {
  const [params, setParams] = useSearchParams();
  /** An item's id, "new", or nothing. */
  const [editing, setEditing] = useState<string | null>(null);

  const past = [...new Set(items.map((one) => one.year))].filter(
    (one) => one < current,
  );
  const asked = Number(params.get("anio"));
  const year = past.includes(asked) ? asked : current;
  const shown = items.filter((one) => one.year === year);
  const open = year === current;

  const change = (next: (now: T[]) => (T | Typed<T>)[]) =>
    save.mutate(next, { onSuccess: () => setEditing(null) });
  const start = (id: string | null) => {
    save.reset();
    setEditing(id);
  };
  const form = (item: T | null) =>
    render({
      item,
      pending: save.isPending,
      error: save.error,
      close: () => start(null),
      onSave: (typed) =>
        change((now) =>
          item
            ? now.map((one) =>
                one.id === item.id ? { ...one, ...typed } : one,
              )
            : [...now, typed],
        ),
    });

  return (
    <section className={CARD}>
      <div className="flex flex-wrap items-center justify-between gap-3 empty:hidden">
        {title && <h1 className="text-xl font-semibold">{title}</h1>}
        {past.length > 0 && (
          <select
            aria-label="Año"
            value={year}
            onChange={(event) => {
              const { value } = event.target;
              start(null);
              setParams(value === String(current) ? {} : { anio: value }, {
                replace: true,
              });
            }}
            className={BOX}
          >
            {[current, ...past].map((one) => (
              <option key={one}>{one}</option>
            ))}
          </select>
        )}
      </div>

      {editing === null && save.error && (
        <div className="mt-4">
          <Problem error={save.error} />
        </div>
      )}
      {shown.length === 0 && editing === null && (
        <p className="mt-4 text-sm text-ink-muted">{empty}</p>
      )}
      <ol className="mt-2 divide-y divide-line">
        {shown.map((item, at) => (
          <li key={item.id} className="py-4">
            {editing === item.id ? (
              form(item)
            ) : (
              <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
                <div className="min-w-0 flex-1 basis-60">{row(item, at)}</div>
                {open && (
                  <div className="ml-auto flex items-center">
                    <button
                      type="button"
                      aria-label={`Subir ${item.title}`}
                      disabled={at === 0}
                      onClick={() =>
                        !save.isPending &&
                        change((now) => moved(now, item.id, -1))
                      }
                      className={ARROW}
                    >
                      <ArrowUp className="size-4" aria-hidden />
                    </button>
                    <button
                      type="button"
                      aria-label={`Bajar ${item.title}`}
                      disabled={at === shown.length - 1}
                      onClick={() =>
                        !save.isPending &&
                        change((now) => moved(now, item.id, 1))
                      }
                      className={ARROW}
                    >
                      <ArrowDown className="size-4" aria-hidden />
                    </button>
                    <button
                      type="button"
                      onClick={() => start(item.id)}
                      className={LINK}
                    >
                      <Pencil className="size-4" aria-hidden />
                      Editar
                    </button>
                    <ConfirmButton
                      label="Borrar"
                      question={`¿Borrar ${item.title}?`}
                      run={() => remove.mutateAsync(item.id)}
                    />
                  </div>
                )}
              </div>
            )}
          </li>
        ))}
        {editing === "new" && <li className="py-4">{form(null)}</li>}
      </ol>

      {open && editing !== "new" && (
        <div className="mt-2 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => start("new")}
            className={`${PRIMARY} inline-flex items-center gap-2`}
          >
            <Plus className="size-4" aria-hidden />
            {add}
          </button>
          {shown.length === 0 && past.length > 0 && (
            <button
              type="button"
              disabled={save.isPending}
              onClick={() =>
                change((now) =>
                  now.length > 0
                    ? now
                    : items
                        .filter((one) => one.year === past[0])
                        .map(({ id: _, year: __, ...rest }) => rest),
                )
              }
              className={`${SECONDARY} inline-flex items-center gap-2`}
            >
              <Copy className="size-4" aria-hidden />
              Copiar de {past[0]}
            </button>
          )}
        </div>
      )}
    </section>
  );
}

/** The end of an item's form. */
export const FormEnd = ({
  pending,
  error,
  close,
}: Pick<FormProps<unknown>, "pending" | "error" | "close">) => (
  <>
    {error && <Problem error={error} />}
    <div className="flex justify-end gap-3">
      <button type="button" onClick={close} className={SECONDARY}>
        Cancelar
      </button>
      <button type="submit" disabled={pending} className={PRIMARY}>
        Guardar
      </button>
    </div>
  </>
);
