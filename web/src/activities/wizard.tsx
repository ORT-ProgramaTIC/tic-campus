import { useQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { activitiesQuery } from "../api/queries.ts";
import type { Activity, MyOffering } from "../api/types.ts";
import { FIELD, PRIMARY, SECONDARY } from "./ui.ts";
import { families, familyOf } from "./versions.ts";

/**
 * Nueva actividad, step by step (F52). Nothing is saved until the last step:
 * what was typed lives in this component, so every step is one `draft`.
 */

const STEPS = ["Actividad", "Modalidad", "Repositorio", "Cursos", "Revisar"];

interface Draft {
  /** The version this one starts from; null starts blank. */
  from: Activity | null;
  title: string;
  description: string;
  version: string;
}

const blank = (year: string): Draft => ({
  from: null,
  title: "",
  description: "",
  version: year,
});

/** A new version of `from`, named after the year unless one already is. */
function versionOf(from: Activity, all: Activity[], year: string): Draft {
  return {
    from,
    title: from.title,
    description: from.description,
    version: taken(from, all).has(year) ? "" : year,
  };
}

const taken = (from: Activity, all: Activity[]) =>
  new Set(
    all
      .filter((one) => familyOf(one) === familyOf(from))
      .map((one) => one.version),
  );

export function ActivityWizard({ offerings }: { offerings: MyOffering[] }) {
  const { data, error } = useQuery(activitiesQuery);
  const from = Number(useSearchParams()[0].get("desde"));
  const year = useParams().year!;

  if (error) {
    return (
      <p role="alert" className="text-sm text-red-600">
        {error.message}
      </p>
    );
  }
  if (!data) return null;
  const all = data.filter((one) => one.subject_id === offerings[0].subjectId);
  const start = all.find((one) => one.id === from);
  return (
    <Wizard
      // Another "Nueva versión" starts over.
      key={from}
      all={all}
      year={year}
      initial={start ? versionOf(start, all, year) : blank(year)}
    />
  );
}

function Wizard({
  all,
  year,
  initial,
}: {
  all: Activity[];
  year: string;
  initial: Draft;
}) {
  const [draft, setDraft] = useState(initial);
  const [step, setStep] = useState(0);
  const last = step === STEPS.length - 1;

  const next = (event: FormEvent) => {
    event.preventDefault();
    if (!last) setStep(step + 1);
  };

  return (
    <section className="mx-auto max-w-3xl rounded-3xl border border-line bg-card p-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">
          {draft.from ? "Nueva versión" : "Nueva actividad"}
        </h1>
        <Link to=".." relative="path" className="text-sm text-ink-muted">
          Cancelar
        </Link>
      </div>
      <Steps step={step} go={setStep} />
      <form onSubmit={next} className="mt-8">
        <h2 className="text-lg font-semibold">{STEPS[step]}</h2>
        <div className="mt-4 min-h-64">
          {step === 0 && (
            <ActivityStep
              all={all}
              year={year}
              draft={draft}
              setDraft={setDraft}
            />
          )}
        </div>
        <div className="mt-8 flex justify-between border-t border-line pt-6">
          {step > 0 ? (
            <button
              type="button"
              onClick={() => setStep(step - 1)}
              className={SECONDARY}
            >
              Atrás
            </button>
          ) : (
            <span />
          )}
          {!last && (
            <button type="submit" className={PRIMARY}>
              Siguiente
            </button>
          )}
        </div>
      </form>
    </section>
  );
}

/** The numbered queue: done, current, to come. A done one goes back to it. */
function Steps({ step, go }: { step: number; go: (to: number) => void }) {
  return (
    <ol className="mt-6 flex">
      {STEPS.map((label, i) => (
        <li
          key={label}
          aria-current={i === step ? "step" : undefined}
          className="relative flex flex-1 flex-col items-center"
        >
          {i > 0 && (
            <span
              aria-hidden
              className={`absolute top-4 right-1/2 h-0.5 w-full ${i <= step ? "bg-lilac-300" : "bg-line"}`}
            />
          )}
          <button
            type="button"
            disabled={i >= step}
            onClick={() => go(i)}
            className="group relative z-1 flex flex-col items-center gap-2"
          >
            <span
              className={`grid size-8 place-items-center rounded-full text-sm font-semibold ${
                i === step
                  ? "bg-lilac-700 text-white ring-4 ring-lilac-100"
                  : i < step
                    ? "bg-lilac-300 text-ink group-hover:bg-lilac-500 group-hover:text-white"
                    : "border border-line bg-card text-ink-muted"
              }`}
            >
              {i + 1}
            </span>
            <span
              className={`text-xs sm:text-sm ${
                i === step
                  ? "font-semibold text-ink"
                  : "text-ink-muted max-sm:sr-only"
              }`}
            >
              {label}
            </span>
          </button>
        </li>
      ))}
    </ol>
  );
}

function ActivityStep({
  all,
  year,
  draft,
  setDraft,
}: {
  all: Activity[];
  year: string;
  draft: Draft;
  setDraft: (draft: Draft) => void;
}) {
  const earlier = families(all);
  const used = draft.from ? taken(draft.from, all) : new Set<string>();
  const repeated = used.has(draft.version.trim());

  return (
    <div className="space-y-5">
      {earlier.length > 0 && (
        <fieldset>
          <legend className="text-sm font-medium">Empezar</legend>
          <div className="mt-1.5 grid gap-3 sm:grid-cols-2">
            <Choice
              checked={!draft.from}
              onPick={() => setDraft(blank(year))}
              label="En blanco"
            />
            <Choice
              checked={!!draft.from}
              onPick={() =>
                setDraft(versionOf(earlier[0].versions[0], all, year))
              }
              label="Desde una anterior"
            />
          </div>
        </fieldset>
      )}
      {draft.from && (
        <div className="grid gap-5 sm:grid-cols-[1fr_12rem]">
          <label className="block text-sm font-medium">
            Actividad anterior
            <select
              value={draft.from.id}
              onChange={(event) =>
                setDraft(
                  versionOf(
                    all.find((one) => one.id === Number(event.target.value))!,
                    all,
                    year,
                  ),
                )
              }
              className={FIELD}
            >
              {earlier.map((family) => (
                <optgroup key={family.id} label={family.title}>
                  {family.versions.map((one) => (
                    <option key={one.id} value={one.id}>
                      {one.title} · {one.version}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          <label className="block text-sm font-medium">
            Versión
            <input
              value={draft.version}
              onChange={(event) =>
                setDraft({ ...draft, version: event.target.value })
              }
              // The browser holds the form back, and says why beside the field.
              ref={(input) =>
                input?.setCustomValidity(
                  repeated ? "Ya hay una versión con ese nombre." : "",
                )
              }
              required
              pattern=".*\S.*"
              maxLength={40}
              className={FIELD}
            />
          </label>
        </div>
      )}
      <label className="block text-sm font-medium">
        Título
        <input
          value={draft.title}
          onChange={(event) =>
            setDraft({ ...draft, title: event.target.value })
          }
          required
          pattern=".*\S.*"
          maxLength={200}
          className={FIELD}
        />
      </label>
      <label className="block text-sm font-medium">
        Descripción <span className="text-ink-muted">(opcional)</span>
        <textarea
          value={draft.description}
          onChange={(event) =>
            setDraft({ ...draft, description: event.target.value })
          }
          rows={4}
          className={FIELD}
        />
      </label>
    </div>
  );
}

function Choice({
  checked,
  onPick,
  label,
}: {
  checked: boolean;
  onPick: () => void;
  label: string;
}) {
  return (
    <label className="cursor-pointer rounded-xl border border-line bg-canvas px-4 py-3 text-sm has-checked:border-lilac-300 has-checked:bg-lilac-50 has-checked:font-medium has-focus-visible:outline-2">
      <input
        type="radio"
        checked={checked}
        onChange={onPick}
        className="sr-only"
      />
      {label}
    </label>
  );
}
