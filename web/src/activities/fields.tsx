import { useQuery } from "@tanstack/react-query";
import { ExternalLink, RefreshCw } from "lucide-react";
import { examsQuery, gradingQuery, templatesQuery } from "../api/queries.ts";
import type {
  Activity,
  Grading,
  MyOffering,
  RepoResource,
} from "../api/types.ts";
import { Picks } from "../picks.tsx";
import { Toggle } from "../toggle.tsx";
import { DateField } from "./date-field.tsx";
import { formatDue, toInstant } from "./dates.ts";
import { FIELD, SECONDARY } from "./ui.ts";

/** What the wizard and an activity's own page both edit. */

export function TeamFields({
  studentsForm,
  maxSize,
  onChange,
}: {
  studentsForm: boolean;
  /** As typed; empty is no maximum. */
  maxSize: string;
  onChange: (change: { studentsForm?: boolean; maxSize?: string }) => void;
}) {
  return (
    <>
      <Toggle
        label="Quién arma los equipos"
        options={[
          { value: "teacher", label: "Docente" },
          { value: "students", label: "Estudiantes" },
        ]}
        value={studentsForm ? "students" : "teacher"}
        onChange={(value) => onChange({ studentsForm: value === "students" })}
      />
      <label className="block text-sm font-medium">
        Tamaño máximo{" "}
        {!studentsForm && <span className="text-ink-muted">(opcional)</span>}
        <input
          type="number"
          min={2}
          max={100}
          required={studentsForm}
          value={maxSize}
          onChange={(event) => onChange({ maxSize: event.target.value })}
          className={`${FIELD} sm:w-32`}
        />
      </label>
    </>
  );
}

export const NOT_MARKED: Grading = {
  type: null,
  compulsory: false,
  revisions: false,
  revisionsUntil: "",
};

const TYPES = [
  { value: "none", label: "Sin nota" },
  { value: "done", label: "Hecha / no hecha" },
  { value: "numeric", label: "Nota 1 a 10" },
] as const;

export const gradingLabel = ({ type, compulsory }: Grading) =>
  TYPES.find((one) => one.value === (type ?? "none"))!.label +
  (compulsory ? " · Obligatoria" : "");

export const revisionsLabel = ({ revisions, revisionsUntil }: Grading) =>
  !revisions
    ? "Sin pedidos de revisión"
    : revisionsUntil
      ? `Revisiones hasta: ${formatDue(toInstant(revisionsUntil))}`
      : "Revisiones sin fecha límite";

/** An exam is always marked from 1 to 10. */
export const examGrading = (grading: Grading): Grading =>
  grading.type === "numeric"
    ? grading
    : { ...grading, type: "numeric", compulsory: false };

export function GradingFields({
  exam = false,
  value,
  onChange,
}: {
  exam?: boolean;
  value: Grading;
  onChange: (value: Grading) => void;
}) {
  return (
    <>
      {!exam && (
        <Toggle
          label="Calificación"
          options={[...TYPES]}
          value={value.type ?? "none"}
          onChange={(type) =>
            onChange({
              ...value,
              type: type === "none" ? null : type,
              compulsory: false,
            })
          }
        />
      )}
      {value.type === "done" && (
        <Toggle
          label="Obligatoria"
          options={[
            { value: "no", label: "No" },
            { value: "yes", label: "Sí" },
          ]}
          value={value.compulsory ? "yes" : "no"}
          onChange={(compulsory) =>
            onChange({ ...value, compulsory: compulsory === "yes" })
          }
        />
      )}
      {value.type && (
        <Toggle
          label="Pedidos de revisión"
          options={[
            { value: "no", label: "No" },
            { value: "yes", label: "Sí" },
          ]}
          value={value.revisions ? "yes" : "no"}
          onChange={(revisions) =>
            onChange({
              ...value,
              revisions: revisions === "yes",
              revisionsUntil: "",
            })
          }
        />
      )}
      {value.type && value.revisions && (
        <div>
          <p className="mb-1.5 text-sm font-medium">
            Fecha límite para pedir revisión{" "}
            <span className="text-ink-muted">(opcional)</span>
          </p>
          <DateField
            label="Fecha límite para pedir revisión"
            edge="end"
            value={value.revisionsUntil}
            onChange={(revisionsUntil) =>
              onChange({ ...value, revisionsUntil })
            }
          />
        </div>
      )}
    </>
  );
}

/** What a recuperatorio can replace (F58): what these courses are marked in,
 *  but another one. `kept` stays whatever it is now. Undefined as it loads. */
export function useCoverable(
  all: Activity[],
  offerings: MyOffering[],
  kept: number[] = [],
): Activity[] | undefined {
  const exams = useQuery(examsQuery).data;
  const gradings = useQuery(gradingQuery(offerings[0].subjectId)).data;
  if (!exams || !gradings) return undefined;
  const marked = new Set(
    gradings.filter((one) => one.type).map((one) => one.runId),
  );
  const mine = new Set(offerings.map((one) => one.offeringId));
  return all.filter(
    (one) =>
      kept.includes(one.id) ||
      (!one.archived_at &&
        !exams.get(one.id)?.length &&
        one.runs.some(
          (run) => mine.has(run.offering_id) && marked.has(run.id),
        )),
  );
}

export const CoversField = ({
  options,
  value,
  onChange,
}: {
  options: Activity[];
  value: number[];
  onChange: (value: number[]) => void;
}) => (
  <Picks
    legend="Recupera"
    missing="Elegí al menos una actividad."
    options={options.map((one) => ({ id: one.id, label: one.title }))}
    value={value}
    onChange={onChange}
  />
);

/** No template can be called this: giTIC takes no slash in a repo's name. */
const EMPTY = "/";

export function TemplateField({
  subjectId,
  kind,
  resources,
  onChange,
}: {
  subjectId: number;
  kind: Activity["kind"];
  resources: RepoResource[];
  onChange: (resources: RepoResource[]) => void;
}) {
  const { data, error, isFetching, refetch } = useQuery(
    templatesQuery(subjectId),
  );
  const [repo] = resources;
  const names = data?.templates.map((one) => one.name) ?? [];
  // The one it has, archived in giTIC since, still works.
  if (repo?.template && !names.includes(repo.template)) {
    names.unshift(repo.template);
  }

  return (
    <>
      <div className="flex flex-wrap items-end gap-3">
        <label className="block min-w-0 flex-1 basis-64 text-sm font-medium">
          Repositorio de cada {kind === "team" ? "equipo" : "estudiante"}
          <select
            value={repo ? (repo.template ?? EMPTY) : ""}
            onChange={({ target: { value } }) =>
              onChange(
                value
                  ? [{ kind: "repo", template: value === EMPTY ? null : value }]
                  : [],
              )
            }
            className={FIELD}
          >
            <option value="">Sin repo</option>
            <option value={EMPTY}>Repo vacío</option>
            {names.length > 0 && (
              <optgroup label="Plantillas">
                {names.map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </optgroup>
            )}
          </select>
        </label>
        <button
          type="button"
          title="Actualizar plantillas"
          aria-label="Actualizar plantillas"
          disabled={isFetching}
          onClick={() => void refetch()}
          className="grid size-10.5 place-items-center rounded-xl border border-line bg-card hover:bg-lilac-50"
        >
          <RefreshCw
            className={`size-4 ${isFetching ? "animate-spin" : ""}`}
            aria-hidden
          />
        </button>
        {data?.org_url && (
          <a
            href={data.org_url}
            target="_blank"
            rel="noreferrer"
            className={`${SECONDARY} inline-flex items-center gap-2`}
          >
            Ver plantillas
            <ExternalLink className="size-4" aria-hidden />
          </a>
        )}
        {data?.new_url && (
          <a
            href={data.new_url}
            target="_blank"
            rel="noreferrer"
            className={`${SECONDARY} inline-flex items-center gap-2`}
          >
            Nueva plantilla
            <ExternalLink className="size-4" aria-hidden />
          </a>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error.message}
        </p>
      )}
    </>
  );
}
