import { useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Copy, Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { useSearchParams } from "react-router";
import { CARD, LINK } from "../activities/page.tsx";
import { BOX, FIELD, PRIMARY, SECONDARY } from "../activities/ui.ts";
import { programQuery, useDeleteUnit, useSaveProgram } from "../api/queries.ts";
import type { MyOffering, ResolvedOffering, Unit } from "../api/types.ts";
import { ConfirmButton } from "../confirm.tsx";
import { Text } from "../markdown.tsx";
import { moved } from "../order.ts";
import { Problem } from "../problem.tsx";

const ARROW =
  "rounded-xl p-2 text-ink-muted hover:bg-lilac-50 hover:text-lilac-700 disabled:invisible";

/** Dashboard › Programa: this year's units; past years' only to look at. */
export function ProgramEditor({ offerings }: { offerings: MyOffering[] }) {
  const { subjectId, year: current } = offerings[0];
  const { data, error } = useQuery(programQuery(subjectId));
  const [params, setParams] = useSearchParams();
  /** A unit's id, "new", or nothing. */
  const [editing, setEditing] = useState<string | null>(null);
  const save = useSaveProgram(subjectId, current);
  const remove = useDeleteUnit(subjectId);

  if (error) return <Problem error={error} />;
  if (!data) return null;

  const past = [...new Set(data.map((one) => one.year))].filter(
    (one) => one < current,
  );
  const asked = Number(params.get("anio"));
  const year = past.includes(asked) ? asked : current;
  const units = data.filter((one) => one.year === year);
  const open = year === current;

  const change = (next: Parameters<typeof save.mutate>[0]) =>
    save.mutate(next, { onSuccess: () => setEditing(null) });
  const start = (id: string | null) => {
    save.reset();
    setEditing(id);
  };
  const form = (unit?: Unit) => (
    <UnitForm
      unit={unit}
      pending={save.isPending}
      error={save.error}
      close={() => start(null)}
      onSave={(typed) =>
        change((now) =>
          unit
            ? now.map((one) =>
                one.id === unit.id ? { ...one, ...typed } : one,
              )
            : [...now, typed],
        )
      }
    />
  );

  return (
    <section className={CARD}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Programa</h1>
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
      {units.length === 0 && editing === null && (
        <p className="mt-4 text-sm text-ink-muted">No hay unidades.</p>
      )}
      <ol className="mt-2 divide-y divide-line">
        {units.map((unit, at) => (
          <li key={unit.id} className="py-4">
            {editing === unit.id ? (
              form(unit)
            ) : (
              <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
                <div className="min-w-0 flex-1 basis-60">
                  <h2 className="font-semibold wrap-break-word">
                    {at + 1}. {unit.title}
                  </h2>
                  {unit.contents && (
                    <div className="mt-1 text-sm text-ink-muted">
                      <Text under={2}>{unit.contents}</Text>
                    </div>
                  )}
                </div>
                {open && (
                  <div className="ml-auto flex items-center">
                    <button
                      type="button"
                      aria-label={`Subir ${unit.title}`}
                      disabled={at === 0}
                      onClick={() =>
                        !save.isPending &&
                        change((now) => moved(now, unit.id, -1))
                      }
                      className={ARROW}
                    >
                      <ArrowUp className="size-4" aria-hidden />
                    </button>
                    <button
                      type="button"
                      aria-label={`Bajar ${unit.title}`}
                      disabled={at === units.length - 1}
                      onClick={() =>
                        !save.isPending &&
                        change((now) => moved(now, unit.id, 1))
                      }
                      className={ARROW}
                    >
                      <ArrowDown className="size-4" aria-hidden />
                    </button>
                    <button
                      type="button"
                      onClick={() => start(unit.id)}
                      className={LINK}
                    >
                      <Pencil className="size-4" aria-hidden />
                      Editar
                    </button>
                    <ConfirmButton
                      label="Borrar"
                      question={`¿Borrar ${unit.title}?`}
                      run={() => remove.mutateAsync(unit.id)}
                    />
                  </div>
                )}
              </div>
            )}
          </li>
        ))}
        {editing === "new" && <li className="py-4">{form()}</li>}
      </ol>

      {open && editing !== "new" && (
        <div className="mt-2 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => start("new")}
            className={`${PRIMARY} inline-flex items-center gap-2`}
          >
            <Plus className="size-4" aria-hidden />
            Agregar unidad
          </button>
          {units.length === 0 && past.length > 0 && (
            <button
              type="button"
              disabled={save.isPending}
              onClick={() =>
                change((now) =>
                  now.length > 0
                    ? now
                    : data
                        .filter((one) => one.year === past[0])
                        .map(({ title, contents }) => ({ title, contents })),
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

function UnitForm({
  unit,
  pending,
  error,
  close,
  onSave,
}: {
  unit?: Unit;
  pending: boolean;
  error: Error | null;
  close: () => void;
  onSave: (typed: Pick<Unit, "title" | "contents">) => void;
}) {
  const [title, setTitle] = useState(unit?.title ?? "");
  const [contents, setContents] = useState(unit?.contents ?? "");
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSave({ title: title.trim(), contents: contents.trim() });
      }}
      className="space-y-4"
    >
      <label className="block text-sm font-medium">
        Título
        <input
          autoFocus
          required
          pattern=".*\S.*"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          className={FIELD}
        />
      </label>
      <label className="block text-sm font-medium">
        Contenidos
        <textarea
          rows={6}
          value={contents}
          onChange={(event) => setContents(event.target.value)}
          className={FIELD}
        />
      </label>
      {error && <Problem error={error} />}
      <div className="flex justify-end gap-3">
        <button type="button" onClick={close} className={SECONDARY}>
          Cancelar
        </button>
        <button type="submit" disabled={pending} className={PRIMARY}>
          Guardar
        </button>
      </div>
    </form>
  );
}

/** Materias › Programa: a card per unit, as a student sees it. */
export function ProgramPage({ offering }: { offering: ResolvedOffering }) {
  const units = offering.program.filter((one) => !one.hidden);
  if (units.length === 0)
    return <p className="mt-6 text-sm text-ink-muted">No hay unidades.</p>;
  return (
    <ol className="mt-6 grid gap-4 md:grid-cols-2">
      {units.map((unit, at) => (
        <li key={unit.id} className={CARD}>
          <p className="text-sm font-medium text-lilac-700">Unidad {at + 1}</p>
          <h2 className="mt-1 text-lg font-semibold wrap-break-word">
            {unit.title}
          </h2>
          {unit.contents && (
            <div className="mt-3 text-sm text-ink-muted">
              <Text under={2}>{unit.contents}</Text>
            </div>
          )}
        </li>
      ))}
    </ol>
  );
}
