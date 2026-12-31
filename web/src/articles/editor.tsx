import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Pencil } from "lucide-react";
import { useState, type FormEvent } from "react";
import {
  Link,
  Navigate,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router";
import { DateField } from "../activities/date-field.tsx";
import { formatDue, toInstant, today, toLocal } from "../activities/dates.ts";
import { CARD, LINK } from "../activities/page.tsx";
import { FIELD, PRIMARY, SECONDARY } from "../activities/ui.ts";
import {
  articleQuery,
  programQuery,
  useArticlesChange,
  useSaveArticle,
} from "../api/queries.ts";
import type { ArticleDetail, MyOffering, Unit } from "../api/types.ts";
import { rotationName } from "../labels.ts";
import { Problem } from "../problem.tsx";
import { ContentFields, useUnsaved } from "./content.tsx";
import { contentOf, EMPTY, type Content } from "./state.ts";
import { ArticleView } from "./view.tsx";

interface Draft extends Content {
  title: string;
  /** The ticked ones. */
  courses: Course[];
}

interface Course {
  id: number;
  /** Since when it has it, if it already does. */
  since: string | null;
  /** The date typed, which replaces `since`; null is when Publicar is pressed. */
  at: string | null;
  isNew: boolean;
  optional: boolean;
}

const editable = (one: ArticleDetail, year: number) =>
  one.year === year && !one.archivedAt && one.activityId === null;

/** `/articulos/:article`: as it was last saved, published or not. */
export function ArticlePreview({ offerings }: { offerings: MyOffering[] }) {
  const { subjectId, year } = offerings[0];
  const { article: id } = useParams();
  const query = articleQuery(subjectId, id!);
  const { data: article, error } = useQuery({
    ...query,
    // Apart from the editor's, which must start from a read of its own.
    queryKey: [...query.queryKey, "preview"],
    staleTime: 0,
  });
  const edit =
    article &&
    (article.activityId
      ? `../../actividades/${article.activityId}`
      : editable(article, year)
        ? "editar"
        : null);
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-center justify-between gap-3">
        <Back to=".." />
        {edit && (
          <Link
            to={edit}
            relative="path"
            className={`${SECONDARY} inline-flex items-center gap-2`}
          >
            <Pencil className="size-4" aria-hidden />
            Editar
          </Link>
        )}
      </div>
      {error && <Problem error={error} />}
      {article && (
        <div className={CARD}>
          <ArticleView {...article} body={article.draft?.body ?? ""} />
        </div>
      )}
    </div>
  );
}

/** `/articulos/:article/editar`, or `/articulos/nuevo`, blank or `?desde=`
 *  another. */
export function ArticleEditor({ offerings }: { offerings: MyOffering[] }) {
  const { subjectId, year } = offerings[0];
  const { article: id } = useParams();
  const from = useSearchParams()[0].get("desde");
  const source = id ?? from;
  const article = useQuery({
    ...articleQuery(subjectId, source ?? ""),
    enabled: source !== null,
  });
  const program = useQuery(programQuery(subjectId));

  const error = article.error ?? program.error;
  if (error) return <Problem error={error} />;
  if (!program.data || (source && !article.data)) return null;
  const found = article.data;

  // What is not edited here is read.
  if (id && found && !editable(found, year))
    return <Navigate to=".." relative="path" replace />;
  const units = program.data.filter((one) => one.year === year);
  return (
    <Editor
      key={source}
      id={id ?? null}
      versionOf={id ? null : from}
      base={id ? (found?.draft?.id ?? null) : null}
      units={units}
      offerings={offerings}
      initial={start(id ?? null, found, program.data, year, offerings)}
    />
  );
}

function start(
  id: string | null,
  found: ArticleDetail | undefined,
  program: Unit[],
  year: number,
  offerings: MyOffering[],
): Draft {
  const everyCourse = offerings.map((one) => ({
    id: one.offeringId,
    since: null,
    at: null,
    isNew: false,
    optional: false,
  }));
  if (!found) return { title: "", ...EMPTY, courses: everyCourse };
  const now = new Date();
  return {
    title: found.title,
    ...contentOf(found, program, year),
    courses: id
      ? found.courses
          .filter((one) =>
            offerings.some((o) => o.offeringId === one.offeringId),
          )
          .map(({ offeringId, publishedAt, isNew, optional }) => {
            const out = !!publishedAt && new Date(publishedAt) <= now;
            return {
              id: offeringId,
              // A date gone by with the text still a draft was never seen.
              since: out && found.published ? publishedAt : null,
              at: publishedAt && !out ? toLocal(publishedAt) : null,
              isNew,
              optional,
            };
          })
      : everyCourse,
  };
}

const Back = ({ to }: { to: string }) => (
  <Link to={to} relative="path" className={LINK}>
    <ArrowLeft className="size-4" aria-hidden />
    Artículos
  </Link>
);

function Editor({
  id,
  versionOf,
  base,
  units,
  offerings,
  initial,
}: {
  id: string | null;
  versionOf: string | null;
  base: string | null;
  units: Unit[];
  offerings: MyOffering[];
  initial: Draft;
}) {
  const { subjectId } = offerings[0];
  const [draft, setDraft] = useState(initial);
  /** As the api has it, and the version it is there. */
  const [saved, setSaved] = useState({ draft: initial, version: base });
  const [noCourse, setNoCourse] = useState(false);
  const save = useSaveArticle(subjectId);
  const archive = useArticlesChange(subjectId);
  const navigate = useNavigate();
  const list = id ? "../.." : "..";
  const set = (change: Partial<Draft>) => {
    setNoCourse(false);
    setDraft((now) => ({ ...now, ...change }));
  };

  const dirty = JSON.stringify(draft) !== JSON.stringify(saved.draft);
  const leaving = useUnsaved(dirty);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (save.isPending) return;
    const button = (event.nativeEvent as SubmitEvent)
      .submitter as HTMLButtonElement | null;
    const publish = button?.value === "publish";
    if (publish && draft.courses.length === 0) return setNoCourse(true);

    const now = new Date().toISOString();
    const { courses, ...rest } = draft;
    const sent = {
      ...draft,
      courses: courses.map((one) =>
        publish && !one.since && !one.at ? { ...one, since: now } : one,
      ),
    };
    save.mutate(
      {
        id,
        body: {
          ...rest,
          title: draft.title.trim(),
          baseVersionId: saved.version,
          versionOf,
          publish,
          courses: sent.courses.map((one) => ({
            offeringId: one.id,
            publishedAt: one.at === null ? one.since : toInstant(one.at),
            isNew: one.isNew,
            optional: one.optional,
          })),
          leave: offerings
            .map((one) => one.offeringId)
            .filter((one) => !courses.some((course) => course.id === one)),
        },
      },
      {
        onSuccess: (made) => {
          leaving.current = publish || !id;
          if (publish) navigate(list, { relative: "path" });
          else if (!id)
            navigate(`../${made.id}/editar`, {
              relative: "path",
              replace: true,
            });
          else setSaved({ draft, version: made.draftId });
        },
      },
    );
  };

  const scheduled =
    draft.courses.length > 0 && draft.courses.every((one) => one.at !== null);

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Back to={list} />
      <form onSubmit={submit} className={`${CARD} space-y-6`}>
        <h1 className="text-xl font-semibold">
          {id
            ? "Editar artículo"
            : versionOf
              ? "Nueva versión"
              : "Nuevo artículo"}
        </h1>
        <label className="block text-sm font-medium">
          Título
          <input
            required
            pattern=".*\S.*"
            maxLength={200}
            value={draft.title}
            onChange={(event) => set({ title: event.target.value })}
            className={FIELD}
          />
        </label>
        <ContentFields
          subjectId={subjectId}
          units={units}
          value={draft}
          onChange={set}
        />
        <Courses
          offerings={offerings}
          courses={draft.courses}
          onChange={(courses) => set({ courses })}
        />
        {noCourse && (
          <p role="alert" className="text-sm text-red-600">
            Elegí al menos un curso.
          </p>
        )}
        {(save.error ?? archive.error) && (
          <Problem error={(save.error ?? archive.error)!} />
        )}
        <div className="flex flex-wrap items-center gap-3 border-t border-line pt-6">
          {id && (
            <button
              type="button"
              disabled={archive.isPending}
              onClick={() =>
                archive.mutate(
                  { method: "DELETE", path: id },
                  { onSuccess: () => navigate(list, { relative: "path" }) },
                )
              }
              className="rounded-xl px-3 py-2.5 text-sm font-medium text-ink-muted hover:bg-lilac-50"
            >
              Archivar
            </button>
          )}
          <div className="ml-auto flex flex-wrap items-center justify-end gap-3">
            {id && !dirty && save.isSuccess && (
              <p role="status" className="text-sm text-ink-muted">
                Guardado
              </p>
            )}
            <button
              type="submit"
              value="draft"
              disabled={save.isPending}
              className={SECONDARY}
            >
              Guardar borrador
            </button>
            <button
              type="submit"
              value="publish"
              disabled={save.isPending}
              className={PRIMARY}
            >
              {scheduled ? "Programar" : "Publicar"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

function Courses({
  offerings,
  courses,
  onChange,
}: {
  offerings: MyOffering[];
  courses: Course[];
  onChange: (courses: Course[]) => void;
}) {
  /** What each had, so unticking and ticking again keeps its date. */
  const [had] = useState(courses);
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 text-sm font-medium">Cursos</legend>
      <ul className="divide-y divide-line rounded-xl border border-line">
        {offerings.map((offering) => {
          const id = offering.offeringId;
          const name = rotationName(offering);
          const course = courses.find((one) => one.id === id);
          const set = (change: Partial<Course>) =>
            onChange(
              courses.map((one) =>
                one.id === id ? { ...one, ...change } : one,
              ),
            );
          return (
            <li
              key={id}
              className="flex min-h-14 flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2 text-sm"
            >
              <label className="flex min-w-24 flex-1 cursor-pointer items-center gap-3 py-1.5 font-medium">
                <input
                  type="checkbox"
                  checked={!!course}
                  onChange={(event) =>
                    onChange(
                      event.target.checked
                        ? [
                            ...courses,
                            had.find((one) => one.id === id) ?? {
                              id,
                              since: null,
                              at: null,
                              isNew: false,
                              optional: false,
                            },
                          ]
                        : courses.filter((one) => one.id !== id),
                    )
                  }
                  className="size-4 accent-lilac-700"
                />
                {name}
              </label>
              {course && (
                <div className="flex gap-x-4 max-sm:w-full">
                  {(
                    [
                      ["isNew", "Nuevo"],
                      ["optional", "Opcional"],
                    ] as const
                  ).map(([key, label]) => (
                    <label
                      key={key}
                      className="flex cursor-pointer items-center gap-2 py-1.5"
                    >
                      <input
                        type="checkbox"
                        aria-label={`${label} en ${name}`}
                        checked={course[key]}
                        onChange={(event) =>
                          set({ [key]: event.target.checked })
                        }
                        className="size-4 accent-lilac-700"
                      />
                      {label}
                    </label>
                  ))}
                </div>
              )}
              {course?.since && course.at === null && (
                <span className="text-ink-muted">
                  Publicado: {formatDue(course.since)}
                </span>
              )}
              {course && (
                <button
                  type="button"
                  onClick={() => set({ at: course.at === null ? "" : null })}
                  className="rounded-xl px-3 py-1.5 font-medium text-lilac-700 hover:bg-lilac-50"
                >
                  {course.at === null
                    ? "Programar fecha"
                    : course.since
                      ? "Dejar publicado"
                      : "Sin fecha"}
                </button>
              )}
              {course && course.at !== null && (
                <div className="w-full pb-2">
                  <DateField
                    edge="start"
                    label={`Fecha de publicación de ${name}`}
                    value={course.at}
                    onChange={(at) => set({ at })}
                    required
                    min={today()}
                  />
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}
