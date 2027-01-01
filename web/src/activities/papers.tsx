import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { examPapersQuery, usePapersChange } from "../api/queries.ts";
import type { Activity, ExamPapers, MyOffering } from "../api/types.ts";
import { useUnsaved } from "../articles/content.tsx";
import { TextField } from "../articles/text-field.tsx";
import { ConfirmButton } from "../confirm.tsx";
import { Picks } from "../picks.tsx";
import { Problem } from "../problem.tsx";
import { CARD, LINK } from "./page.tsx";
import { FIELD, PRIMARY, SECONDARY, STATE_TONE } from "./ui.ts";

type Course = { id: number; label: string };

/** What an exam asks (F58), which each course gets to read when published. */
export function Papers({
  activity,
  offerings,
  nameOf,
}: {
  activity: Activity;
  offerings: MyOffering[];
  nameOf: (offeringId: number) => string;
}) {
  const { subjectId } = offerings[0];
  const { data, error } = useQuery(examPapersQuery(subjectId, activity.id));
  const change = usePapersChange(subjectId, activity.id);
  // A paper's id, or "new".
  const [open, setOpen] = useState<string | null>(null);
  const close = () => setOpen(null);
  const courses = activity.runs.map((run) => ({
    id: run.id,
    label: nameOf(run.offering_id),
  }));

  return (
    <section className={CARD}>
      <h2 className="text-lg font-semibold">Enunciado</h2>
      {error && <Problem error={error} />}
      {data && data.papers.length > 0 && (
        <ul className="mt-4 divide-y divide-line rounded-xl border border-line text-sm">
          {data.papers.map((paper) => (
            <li key={paper.id} className="px-4 py-3">
              {open === paper.id ? (
                <PaperForm
                  subjectId={subjectId}
                  activityId={activity.id}
                  courses={courses}
                  paper={paper}
                  close={close}
                />
              ) : (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium wrap-break-word">
                      {paper.title}
                    </span>
                    <span className="block text-ink-muted">
                      {courses
                        .filter((one) => paper.runs.includes(one.id))
                        .map((one) => one.label)
                        .join(" · ")}
                    </span>
                  </span>
                  <div className="ml-auto flex">
                    <button
                      type="button"
                      aria-label={`Editar ${paper.title}`}
                      onClick={() => setOpen(paper.id)}
                      className={LINK}
                    >
                      Editar
                    </button>
                    <ConfirmButton
                      label="Borrar"
                      question={`¿Borrar ${paper.title}?`}
                      run={() =>
                        change.mutateAsync({
                          method: "DELETE",
                          path: `papers/${paper.id}`,
                        })
                      }
                    />
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {data && open === "new" && (
        <div className="mt-4 rounded-xl border border-line px-4 py-3">
          <PaperForm
            subjectId={subjectId}
            activityId={activity.id}
            courses={courses}
            paper={blank(data, courses)}
            close={close}
          />
        </div>
      )}
      {data && open !== "new" && courses.length > 0 && (
        <button
          type="button"
          onClick={() => setOpen("new")}
          className={`${LINK} mt-3`}
        >
          <Plus className="size-4" aria-hidden />
          Agregar enunciado
        </button>
      )}
      {data && data.papers.length > 0 && (
        <ul
          aria-label="Publicación del enunciado"
          className="mt-4 divide-y divide-line rounded-xl border border-line text-sm"
        >
          {courses
            .filter((one) => data.papers.some((p) => p.runs.includes(one.id)))
            .map(({ id, label }) => {
              const published = data.published.includes(id);
              const state = published ? "Publicado" : "Oculto";
              const set = (next: boolean) => ({
                method: "PUT" as const,
                path: `papers-published/${id}`,
                body: { published: next },
              });
              return (
                <li
                  key={id}
                  className="flex min-h-14 flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2"
                >
                  <span className="flex-1 font-medium">{label}</span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${STATE_TONE[state]}`}
                  >
                    {state}
                  </span>
                  {published ? (
                    <button
                      type="button"
                      aria-label={`Ocultar en ${label}`}
                      disabled={change.isPending}
                      onClick={() => change.mutate(set(false))}
                      className={SECONDARY}
                    >
                      Ocultar
                    </button>
                  ) : (
                    // Asks first: a class may be about to sit it.
                    <ConfirmButton
                      label="Publicar"
                      tone="primary"
                      question={`¿Publicar el enunciado en ${label}?`}
                      note={data.papers
                        .filter((one) => one.runs.includes(id))
                        .map((one) => one.title)
                        .join(" · ")}
                      run={() => change.mutateAsync(set(true))}
                    />
                  )}
                </li>
              );
            })}
        </ul>
      )}
      {change.error && <Problem error={change.error} />}
    </section>
  );
}

type Draft = { id?: string; title: string; body: string; runs: number[] };

/** For the courses that have none yet, or else for all of them. */
function blank(data: ExamPapers, courses: Course[]): Draft {
  const ids = courses.map((one) => one.id);
  const without = ids.filter(
    (id) => !data.papers.some((one) => one.runs.includes(id)),
  );
  return {
    title: "Enunciado",
    body: "",
    runs: without.length ? without : ids,
  };
}

function PaperForm({
  subjectId,
  activityId,
  courses,
  paper,
  close,
}: {
  subjectId: number;
  activityId: number;
  courses: Course[];
  paper: Draft;
  close: () => void;
}) {
  // As they were on opening: a read meanwhile must not change what was there.
  const [initial] = useState(paper);
  const [draft, setDraft] = useState(initial);
  const change = usePapersChange(subjectId, activityId);
  useUnsaved(JSON.stringify(draft) !== JSON.stringify(initial));
  const save = (event: FormEvent) => {
    event.preventDefault();
    const { id, ...body } = draft;
    change.mutate(
      {
        method: id ? "PUT" : "POST",
        path: id ? `papers/${id}` : "papers",
        body,
      },
      { onSuccess: close },
    );
  };
  return (
    <form onSubmit={save} className="space-y-5 py-2">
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
      <Picks
        legend="Cursos"
        missing="Elegí al menos un curso."
        options={courses}
        value={draft.runs}
        onChange={(runs) => setDraft({ ...draft, runs })}
      />
      <TextField
        subjectId={subjectId}
        value={draft.body}
        // An upload can finish after more was typed.
        onChange={(body) => setDraft((now) => ({ ...now, body }))}
      />
      {change.error && <Problem error={change.error} />}
      <div className="flex justify-end gap-3">
        <button type="button" onClick={close} className={SECONDARY}>
          Cancelar
        </button>
        <button type="submit" disabled={change.isPending} className={PRIMARY}>
          Guardar
        </button>
      </div>
    </form>
  );
}
