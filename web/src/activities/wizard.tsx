import { useQuery } from "@tanstack/react-query";
import { useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import {
  activitiesQuery,
  articlesQuery,
  examsQuery,
  gradingQuery,
  programQuery,
  useCreateActivity,
  useSaveExam,
  useSaveGrading,
  useSaveInstructions,
} from "../api/queries.ts";
import type {
  Activity,
  Article,
  Grading,
  MyOffering,
  RepoResource,
  Unit,
} from "../api/types.ts";
import { ContentFields, useUnsaved } from "../articles/content.tsx";
import { unitLabel, type Content } from "../articles/state.ts";
import { rotationName } from "../labels.ts";
import { Problem } from "../problem.tsx";
import { Toggle } from "../toggle.tsx";
import { DateField } from "./date-field.tsx";
import { dueLabel, examLabel, toInstant, today } from "./dates.ts";
import {
  CoversField,
  GradingFields,
  NOT_MARKED,
  TeamFields,
  TemplateField,
  examGrading,
  gradingLabel,
  revisionsLabel,
  useCoverable,
} from "./fields.tsx";
import { useInstructions } from "./instructions.tsx";
import { FIELD, PRIMARY, SECONDARY } from "./ui.ts";
import { families, familyOf, suggestSlug } from "./versions.ts";

/**
 * Nueva actividad, step by step (F52). Nothing is saved until the last step:
 * what was typed lives in this component, so every step is one `draft`.
 */

const STEPS = [
  "Actividad",
  "Instrucciones",
  "Modalidad",
  "Repositorio",
  "Cursos",
  "Revisar",
];
/** An exam (F58) is on paper and each student's own: no teams, no repo. */
const EXAM_STEPS = ["Examen", "Temario", "Cursos", "Revisar"];

interface Draft {
  /** The version this one starts from; null starts blank. */
  from: Activity | null;
  title: string;
  /** Null follows the version it starts from, until something is changed. */
  content: Content | null;
  version: string;
  kind: Activity["kind"];
  studentsForm: boolean;
  /** As typed; empty is no maximum. */
  maxSize: string;
  /** What a recuperatorio replaces; null is no such thing. */
  covers: number[] | null;
  resources: RepoResource[];
  /** Null follows the suggestion, until somebody types one. */
  slug: string | null;
  /** Every ticked course's deadline, unless it has its own. */
  due: string;
  courses: { id: number; due: string | null }[];
  /** Every course's; its own page sets one apart. Null follows the version it
   *  starts from. */
  grading: Grading | null;
  /** Null publishes right away. */
  publishAt: string | null;
}

const blank = (year: string): Draft => ({
  from: null,
  title: "",
  content: null,
  version: year,
  kind: "individual",
  studentsForm: false,
  maxSize: "",
  covers: null,
  resources: [],
  slug: null,
  due: "",
  courses: [],
  grading: null,
  publishAt: null,
});

/** A new version of `from`, named after the year unless one already is. */
function versionOf(from: Activity, all: Activity[], year: string): Draft {
  return {
    ...blank(year),
    from,
    title: from.title,
    version: taken(from, all).has(year) ? "" : year,
    kind: from.kind,
    studentsForm: from.students_form_teams,
    maxSize: String(from.max_team_size ?? ""),
    resources: from.resources,
  };
}

const taken = (from: Activity, all: Activity[]) =>
  new Set(
    all
      .filter((one) => familyOf(one) === familyOf(from))
      .map((one) => one.version),
  );

/** The name typed in Repositorio, else the suggestion. */
function slugOf(draft: Draft, all: Activity[]): string {
  if (draft.slug !== null && draft.resources.length > 0) return draft.slug;
  const used = new Set(all.map((one) => one.slug));
  return suggestSlug(draft.title, draft.version, draft.from, used);
}

const dueOf = (draft: Draft, course: Draft["courses"][number]) =>
  toInstant(course.due ?? draft.due);

export function ActivityWizard({
  offerings,
  exam = false,
}: {
  offerings: MyOffering[];
  exam?: boolean;
}) {
  const { subjectId } = offerings[0];
  const exams = useQuery(examsQuery);
  const activities = useQuery(activitiesQuery);
  const articles = useQuery(articlesQuery(subjectId));
  const program = useQuery(programQuery(subjectId));
  const grading = useQuery(gradingQuery(subjectId));
  const error =
    activities.error ??
    exams.error ??
    articles.error ??
    program.error ??
    grading.error;
  const from = Number(useSearchParams()[0].get("desde"));
  const year = useParams().year!;

  if (error) {
    return (
      <p role="alert" className="text-sm text-red-600">
        {error.message}
      </p>
    );
  }
  if (
    !activities.data ||
    !exams.data ||
    !articles.data ||
    !program.data ||
    !grading.data
  ) {
    return null;
  }
  const all = activities.data.filter((one) => one.subject_id === subjectId);
  const start = all.find((one) => one.id === from);
  return (
    <Wizard
      // Another "Nueva versión" starts over.
      key={from}
      exam={exam}
      all={all}
      alike={all.filter((one) => exams.data.has(one.id) === exam)}
      articles={articles.data}
      program={program.data}
      gradings={grading.data}
      year={year}
      offerings={offerings}
      initial={start ? versionOf(start, all, year) : blank(year)}
    />
  );
}

function Wizard({
  exam,
  all,
  alike,
  articles,
  program,
  gradings,
  year,
  offerings,
  initial,
}: {
  exam: boolean;
  all: Activity[];
  /** The exams among `all`, or the rest: what a new one can start from. */
  alike: Activity[];
  articles: Article[];
  program: Unit[];
  gradings: (Grading & { runId: number })[];
  year: string;
  offerings: MyOffering[];
  initial: Draft;
}) {
  const [draft, setDraft] = useState(initial);
  const [step, setStep] = useState(0);
  const steps = exam ? EXAM_STEPS : STEPS;
  const at = steps[step];
  const last = step === steps.length - 1;
  /** With no course there is nobody to publish it to. */
  const draftOnly = draft.courses.length === 0;
  const create = useCreateActivity();
  const subjectId = offerings[0].subjectId;
  const instructions = useSaveInstructions(subjectId);
  const saveGrading = useSaveGrading(subjectId);
  const makeExam = useSaveExam(subjectId);
  /** Created, and the rest not saved: only that is left to do. */
  const [made, setMade] = useState<number | null>(null);
  const pending =
    create.isPending ||
    makeExam.isPending ||
    saveGrading.isPending ||
    instructions.isPending;
  const navigate = useNavigate();
  const copied = useInstructions(
    subjectId,
    Number(year),
    draft.from,
    articles,
    program,
  );
  const content = draft.content ?? copied.content;
  const chosen = draft.grading ?? {
    ...(gradings.find(({ runId }) =>
      draft.from?.runs.some((run) => run.id === runId),
    ) ?? NOT_MARKED),
    // The earlier version's has passed.
    revisionsUntil: "",
  };
  const grading = exam ? examGrading(chosen) : chosen;
  /** The ticked courses that use marks. */
  const marked = draft.courses
    .map((one) => one.id)
    .filter((id) =>
      offerings.some((one) => one.offeringId === id && one.marks),
    );
  const coverable = useCoverable(all, offerings);
  const units = program.filter((one) => one.year === Number(year));
  /** A recuperatorio is for a course that had what it replaces. */
  const runsAny = (covers: number[], { offeringId }: MyOffering) =>
    all.some(
      (one) =>
        covers.includes(one.id) &&
        one.runs.some((run) => run.offering_id === offeringId),
    );
  const leaving = useUnsaved(draft !== initial);

  const save = async (published_at: string | null) => {
    if (!content) return;
    const team = draft.kind === "team";
    try {
      const activityId =
        made ??
        (
          await create.mutateAsync({
            subject_id: subjectId,
            title: draft.title.trim(),
            slug: slugOf(draft, all),
            kind: draft.kind,
            resources: draft.resources,
            students_form_teams: team && draft.studentsForm,
            max_team_size: team && draft.maxSize ? Number(draft.maxSize) : null,
            version: draft.version.trim(),
            version_of: draft.from && familyOf(draft.from),
            runs: draft.courses.map((one) => ({
              offering_id: one.id,
              due_at: dueOf(draft, one),
              published_at,
            })),
          })
        ).id;
      setMade(activityId);
      if (exam) {
        await makeExam.mutateAsync({
          activityId,
          covers: draft.covers ?? [],
        });
      }
      // First, because saving it twice is harmless.
      if (grading.type && marked.length > 0) {
        await saveGrading.mutateAsync({
          activityId,
          offeringIds: marked,
          grading,
        });
      }
      await instructions.mutateAsync({
        activityId,
        body: { ...content, baseVersionId: null },
      });
    } catch {
      return; // Each one's `error` is on screen.
    }
    leaving.current = true;
    void navigate("..", { relative: "path" });
  };

  const next = (event: FormEvent) => {
    event.preventDefault();
    if (!last) setStep(step + 1);
    else if (draftOnly) void save(null);
    else if (draft.publishAt === null) void save(new Date().toISOString());
    else void save(toInstant(draft.publishAt));
  };

  return (
    <section className="rounded-3xl border border-line bg-card p-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">
          {draft.from
            ? "Nueva versión"
            : exam
              ? "Nuevo examen"
              : "Nueva actividad"}
        </h1>
        <Link to=".." relative="path" className="text-sm text-ink-muted">
          Cancelar
        </Link>
      </div>
      <Steps steps={steps} step={step} go={setStep} locked={made !== null} />
      <form onSubmit={next} className="mt-8">
        <h2 className="text-lg font-semibold">{at}</h2>
        <div className="mt-4 min-h-64">
          {step === 0 && (
            <ActivityStep
              exam={exam}
              alike={alike}
              coverable={exam ? (coverable ?? []) : []}
              all={all}
              year={year}
              draft={draft}
              setDraft={setDraft}
            />
          )}
          {step === 1 && copied.error && <Problem error={copied.error} />}
          {step === 1 && content && (
            <div className="space-y-5">
              <ContentFields
                subjectId={subjectId}
                units={units}
                value={content}
                onChange={(change) =>
                  setDraft((now) => ({
                    ...now,
                    content: { ...(now.content ?? content), ...change },
                  }))
                }
              />
            </div>
          )}
          {at === "Modalidad" && (
            <GroupsStep draft={draft} setDraft={setDraft} />
          )}
          {at === "Repositorio" && (
            <RepoStep
              all={all}
              subjectId={subjectId}
              draft={draft}
              setDraft={setDraft}
            />
          )}
          {at === "Cursos" && (
            <CoursesStep
              exam={exam}
              offerings={
                draft.covers
                  ? offerings.filter((one) => runsAny(draft.covers!, one))
                  : offerings
              }
              grading={marked.length > 0 ? grading : null}
              draft={draft}
              setDraft={setDraft}
            />
          )}
          {last && (
            <ReviewStep
              exam={exam}
              all={all}
              unit={unitLabel(content?.unitId ?? null, units)}
              written={!!content?.body.trim()}
              grading={marked.length > 0 ? grading : null}
              offerings={offerings}
              draft={draft}
              setDraft={setDraft}
            />
          )}
        </div>
        {last && create.error && (
          <p role="alert" className="mt-6 text-sm text-red-600">
            {create.error.message}
          </p>
        )}
        {last && makeExam.error && (
          <p role="alert" className="mt-6 text-sm text-red-600">
            El examen no se terminó de crear: {makeExam.error.message}
          </p>
        )}
        {last && saveGrading.error && (
          <p role="alert" className="mt-6 text-sm text-red-600">
            {exam ? "El examen" : "La actividad"} se creó, pero su calificación
            no se guardó:
            {saveGrading.error.message}
          </p>
        )}
        {last && instructions.error && (
          <p role="alert" className="mt-6 text-sm text-red-600">
            {exam
              ? "El examen se creó, pero su temario no se guardó: "
              : "La actividad se creó, pero sus instrucciones no se guardaron: "}
            {instructions.error.message}
          </p>
        )}
        <div className="mt-8 flex flex-wrap justify-between gap-3 border-t border-line pt-6">
          {step > 0 && made === null ? (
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
          <div className="ml-auto flex flex-wrap justify-end gap-3">
            {last && made === null && !draftOnly && (
              <button
                type="button"
                disabled={pending}
                onClick={() => void save(null)}
                className={SECONDARY}
              >
                Guardar borrador
              </button>
            )}
            <button
              type="submit"
              disabled={pending || (step === 1 && !content)}
              // The second half of a double click on Siguiente lands on
              // Publicar, which takes its place.
              onClick={(event) => event.detail > 1 && event.preventDefault()}
              className={PRIMARY}
            >
              {!last
                ? "Siguiente"
                : made !== null
                  ? "Reintentar"
                  : draftOnly
                    ? "Guardar borrador"
                    : draft.publishAt === null
                      ? "Publicar"
                      : "Programar"}
            </button>
          </div>
        </div>
      </form>
    </section>
  );
}

/** The numbered queue: done, current, to come. A done one goes back to it. */
function Steps({
  steps,
  step,
  go,
  locked,
}: {
  steps: string[];
  step: number;
  go: (to: number) => void;
  locked: boolean;
}) {
  return (
    <ol className="mt-6 flex">
      {steps.map((label, i) => (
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
            disabled={i >= step || locked}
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
  exam,
  alike,
  coverable,
  all,
  year,
  draft,
  setDraft,
}: {
  exam: boolean;
  alike: Activity[];
  /** What a recuperatorio could replace. */
  coverable: Activity[];
  all: Activity[];
  year: string;
  draft: Draft;
  setDraft: (draft: Draft) => void;
}) {
  const earlier = families(alike);
  const used = draft.from ? taken(draft.from, all) : new Set<string>();
  const repeated = used.has(draft.version.trim());

  return (
    <div className="space-y-5">
      {earlier.length > 0 && (
        <Toggle
          label="Empezar"
          options={[
            { value: "blank", label: "En blanco" },
            {
              value: "earlier",
              label: exam ? "Desde uno anterior" : "Desde una anterior",
            },
          ]}
          value={draft.from ? "earlier" : "blank"}
          onChange={(value) =>
            setDraft(
              value === "blank"
                ? blank(year)
                : versionOf(earlier[0].versions[0], all, year),
            )
          }
        />
      )}
      {draft.from && (
        <div className="grid gap-5 sm:grid-cols-[1fr_12rem]">
          <label className="block text-sm font-medium">
            {exam ? "Examen anterior" : "Actividad anterior"}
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
      {coverable.length > 0 && (
        <Toggle
          label="Tipo"
          options={[
            { value: "first", label: "Examen" },
            { value: "retake", label: "Recuperatorio" },
          ]}
          value={draft.covers ? "retake" : "first"}
          onChange={(value) =>
            setDraft({
              ...draft,
              covers: value === "retake" ? [] : null,
              courses: [],
            })
          }
        />
      )}
      {draft.covers && (
        <CoversField
          options={coverable}
          value={draft.covers}
          // Which courses can have it depends on these.
          onChange={(covers) => setDraft({ ...draft, covers, courses: [] })}
        />
      )}
    </div>
  );
}

function GroupsStep({
  draft,
  setDraft,
}: {
  draft: Draft;
  setDraft: (draft: Draft) => void;
}) {
  return (
    <div className="space-y-5">
      <Toggle
        label="Modalidad"
        hideLabel
        options={[
          { value: "individual", label: "Individual" },
          { value: "team", label: "En equipos" },
        ]}
        value={draft.kind}
        onChange={(kind) => setDraft({ ...draft, kind })}
      />
      {draft.kind === "team" && (
        <TeamFields
          studentsForm={draft.studentsForm}
          maxSize={draft.maxSize}
          onChange={(change) => setDraft({ ...draft, ...change })}
        />
      )}
    </div>
  );
}

function RepoStep({
  all,
  subjectId,
  draft,
  setDraft,
}: {
  all: Activity[];
  subjectId: number;
  draft: Draft;
  setDraft: (draft: Draft) => void;
}) {
  const [repo] = draft.resources;
  const used = new Set(all.map((one) => one.slug));
  const slug = slugOf(draft, all);

  return (
    <div className="space-y-5">
      <TemplateField
        subjectId={subjectId}
        kind={draft.kind}
        resources={draft.resources}
        onChange={(resources) => setDraft({ ...draft, resources })}
      />
      {repo && (
        <div>
          <label className="block text-sm font-medium">
            Nombre de los repos
            <input
              value={slug}
              onChange={(event) =>
                setDraft({ ...draft, slug: event.target.value })
              }
              ref={(input) =>
                input?.setCustomValidity(
                  used.has(slug)
                    ? "Otra actividad de la materia ya usa ese nombre."
                    : /^[a-z][a-z0-9-]*$/.test(slug)
                      ? ""
                      : "Minúsculas, números y guiones, empezando con una letra.",
                )
              }
              className={`${FIELD} font-mono`}
            />
          </label>
          <p className="mt-1.5 font-mono text-xs text-ink-muted">
            {slug}-{draft.kind === "team" ? "los-pinos" : "ana.perez"}
          </p>
        </div>
      )}
    </div>
  );
}

function CoursesStep({
  exam,
  offerings,
  grading,
  draft,
  setDraft,
}: {
  exam: boolean;
  offerings: MyOffering[];
  /** Null when no ticked course uses marks. */
  grading: Grading | null;
  draft: Draft;
  setDraft: (draft: Draft) => void;
}) {
  const date = exam ? "Fecha del examen" : "Fecha de entrega";
  const edge = exam ? "start" : "end";
  const setDue = (id: number, due: string | null) =>
    setDraft({
      ...draft,
      courses: draft.courses.map((one) => (one.id === id ? { id, due } : one)),
    });

  return (
    <div className="space-y-5">
      <div>
        <p className="mb-1.5 text-sm font-medium">
          {date} {!exam && <span className="text-ink-muted">(opcional)</span>}
        </p>
        <DateField
          label={date}
          edge={edge}
          // Not while every course has its own.
          required={exam && draft.courses.some((one) => one.due === null)}
          value={draft.due}
          onChange={(due) => setDraft({ ...draft, due })}
        />
      </div>
      <fieldset className="min-w-0">
        <legend className="mb-1.5 text-sm font-medium">
          Cursos <span className="text-ink-muted">(opcional)</span>
        </legend>
        <ul className="divide-y divide-line rounded-xl border border-line">
          {offerings.map((offering) => {
            const id = offering.offeringId;
            const course = draft.courses.find((one) => one.id === id);
            const name = rotationName(offering);
            return (
              <li
                key={id}
                className="flex min-h-14 flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2 text-sm sm:px-4"
              >
                <label className="flex min-w-24 flex-1 cursor-pointer items-center gap-3 py-1.5 font-medium">
                  <input
                    type="checkbox"
                    checked={!!course}
                    onChange={(event) =>
                      setDraft({
                        ...draft,
                        courses: event.target.checked
                          ? [...draft.courses, { id, due: null }]
                          : draft.courses.filter((one) => one.id !== id),
                      })
                    }
                  />
                  {name}
                </label>
                {course && (
                  <button
                    type="button"
                    onClick={() =>
                      setDue(id, course.due === null ? draft.due : null)
                    }
                    className="rounded-xl px-3 py-1.5 font-medium text-lilac-700 hover:bg-lilac-50"
                  >
                    {course.due === null ? "Otra fecha" : "Misma fecha"}
                  </button>
                )}
                {course && course.due !== null && (
                  <div className="w-full pb-2">
                    <DateField
                      edge={edge}
                      required={exam}
                      label={`${date} de ${name}`}
                      value={course.due}
                      onChange={(due) => setDue(id, due)}
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </fieldset>
      {grading && (
        <GradingFields
          exam={exam}
          value={grading}
          onChange={(grading) => setDraft({ ...draft, grading })}
        />
      )}
    </div>
  );
}

function ReviewStep({
  exam,
  all,
  unit,
  written,
  grading,
  offerings,
  draft,
  setDraft,
}: {
  exam: boolean;
  all: Activity[];
  unit: string;
  written: boolean;
  grading: Grading | null;
  offerings: MyOffering[];
  draft: Draft;
  setDraft: (draft: Draft) => void;
}) {
  const [repo] = draft.resources;
  const rows: [string, ReactNode][] = [
    ["Título", draft.title],
    ["Versión", draft.version],
    ...(draft.covers
      ? [
          [
            "Recupera",
            all
              .filter((one) => draft.covers!.includes(one.id))
              .map((one) => one.title)
              .join("\n"),
          ] as [string, ReactNode],
        ]
      : []),
    ["Unidad", unit],
    exam
      ? ["Temario", written ? "Escrito" : "Vacío"]
      : ["Instrucciones", written ? "Escritas" : "Vacías"],
    ...(exam
      ? []
      : ([
          [
            "Modalidad",
            draft.kind === "individual"
              ? "Individual"
              : [
                  "En equipos",
                  draft.studentsForm
                    ? "los arman estudiantes"
                    : "los arma docente",
                  draft.maxSize && `hasta ${draft.maxSize}`,
                ]
                  .filter(Boolean)
                  .join(" · "),
          ],
          [
            "Repositorio",
            repo ? (
              <>
                {repo.template ?? "Repo vacío"} ·{" "}
                <span className="font-mono">{slugOf(draft, all)}</span>
              </>
            ) : (
              "Sin repo"
            ),
          ],
        ] as [string, ReactNode][])),
    [
      "Cursos",
      draft.courses.length === 0 ? (
        "Sin cursos"
      ) : (
        <ul key="courses">
          {offerings.map((offering) => {
            const course = draft.courses.find(
              (one) => one.id === offering.offeringId,
            );
            return (
              course && (
                <li key={course.id} className="flex gap-4">
                  <span className="w-10 shrink-0 font-medium">
                    {rotationName(offering)}
                  </span>
                  <span className="text-ink-muted">
                    {(exam ? examLabel : dueLabel)(dueOf(draft, course))}
                  </span>
                </li>
              )
            );
          })}
        </ul>
      ),
    ],
    ...(grading
      ? [
          [
            "Calificación",
            gradingLabel(grading) +
              (grading.type ? `\n${revisionsLabel(grading)}` : ""),
          ] as [string, ReactNode],
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      <dl className="divide-y divide-line rounded-xl border border-line text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="gap-4 px-4 py-3 sm:flex">
            <dt className="w-32 shrink-0 text-ink-muted">{label}</dt>
            <dd className="min-w-0 wrap-break-word whitespace-pre-line">
              {value}
            </dd>
          </div>
        ))}
      </dl>
      {draft.courses.length > 0 && (
        <div className="rounded-xl border border-line p-4">
          <Toggle
            label="Publicación"
            hint={`¿Querés que ${exam ? "el examen esté" : "la actividad esté"} disponible ahora o más adelante?`}
            options={[
              { value: "now", label: "Ahora" },
              { value: "later", label: "Más adelante" },
            ]}
            value={draft.publishAt === null ? "now" : "later"}
            onChange={(value) =>
              setDraft({ ...draft, publishAt: value === "now" ? null : "" })
            }
          />
          {draft.publishAt !== null && (
            <div className="mt-4 space-y-2.5 border-t border-line pt-4">
              <p aria-hidden className="text-sm font-medium">
                Fecha de publicación
              </p>
              <DateField
                label="Fecha de publicación"
                value={draft.publishAt}
                onChange={(publishAt) => setDraft({ ...draft, publishAt })}
                edge="start"
                required
                min={today()}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
