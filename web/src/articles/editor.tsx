import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  Link,
  useBlocker,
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
  useUpload,
} from "../api/queries.ts";
import type { ArticleDetail, MyOffering, Unit } from "../api/types.ts";
import { rotationName } from "../labels.ts";
import { fileUrl } from "../markdown.tsx";
import { Problem } from "../problem.tsx";
import { IMAGES, TextField } from "./text-field.tsx";
import { ArticleView } from "./view.tsx";

interface Draft {
  title: string;
  subtitle: string;
  imageId: string | null;
  unitId: string | null;
  body: string;
  /** The ticked ones. */
  courses: Course[];
}

interface Course {
  id: number;
  /** Since when it has it, if it already does. */
  since: string | null;
  /** The date typed; null is when Publicar is pressed. */
  at: string | null;
}

/** `/articulos/:article`, or `/articulos/nuevo`, blank or `?desde=` another. */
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

  if (id && found && (found.year !== year || found.archivedAt))
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <Back />
        <div className={CARD}>
          <ArticleView {...found} body={found.draft?.body ?? ""} />
        </div>
      </div>
    );
  const units = program.data.filter((one) => one.year === year);
  return (
    <Editor
      key={source}
      id={id ?? null}
      versionOf={id ? null : from}
      base={id ? (found?.draft?.id ?? null) : null}
      units={units}
      offerings={offerings}
      initial={start(id ?? null, found, program.data, units, offerings)}
    />
  );
}

function start(
  id: string | null,
  found: ArticleDetail | undefined,
  program: Unit[],
  units: Unit[],
  offerings: MyOffering[],
): Draft {
  const everyCourse = offerings.map((one) => ({
    id: one.offeringId,
    since: null,
    at: null,
  }));
  if (!found)
    return {
      title: "",
      subtitle: "",
      imageId: null,
      unitId: null,
      body: "",
      courses: everyCourse,
    };
  const { title, subtitle, imageId } = found;
  // Another year's unit: this year's by the same name, if there is one.
  const named = program.find((one) => one.id === found.unitId)?.title;
  const now = new Date();
  return {
    title,
    subtitle,
    imageId,
    unitId: id
      ? found.unitId
      : (units.find((one) => one.title === named)?.id ?? null),
    body: found.draft?.body ?? "",
    courses: id
      ? found.courses
          .filter((one) =>
            offerings.some((o) => o.offeringId === one.offeringId),
          )
          .map(({ offeringId, publishedAt }) => {
            const out = !!publishedAt && new Date(publishedAt) <= now;
            return {
              id: offeringId,
              // A date gone by with the text still a draft was never seen.
              since: out && found.published ? publishedAt : null,
              at: publishedAt && !out ? toLocal(publishedAt) : null,
            };
          })
      : everyCourse,
  };
}

const Back = () => (
  <Link to=".." relative="path" className={LINK}>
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
  const set = (change: Partial<Draft>) => {
    setNoCourse(false);
    setDraft((now) => ({ ...now, ...change }));
  };

  const dirty = JSON.stringify(draft) !== JSON.stringify(saved.draft);
  const leaving = useRef(false);
  useBlocker(
    () => dirty && !leaving.current && !window.confirm("¿Salir sin guardar?"),
  );
  useEffect(() => {
    if (!dirty) return;
    const ask = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [dirty]);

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
            publishedAt: one.since ?? (one.at && toInstant(one.at)),
          })),
          leave: offerings
            .map((one) => one.offeringId)
            .filter((one) => !courses.some((course) => course.id === one)),
        },
      },
      {
        onSuccess: (made) => {
          leaving.current = publish || !id;
          if (publish) navigate("..", { relative: "path" });
          else if (!id)
            navigate(`../${made.id}`, { relative: "path", replace: true });
          else setSaved({ draft, version: made.draftId });
        },
      },
    );
  };

  const scheduled =
    draft.courses.length > 0 &&
    draft.courses.every((one) => !one.since && one.at !== null);

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Back />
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
        <label className="block text-sm font-medium">
          Subtítulo <span className="text-ink-muted">(opcional)</span>
          <input
            maxLength={300}
            value={draft.subtitle}
            onChange={(event) => set({ subtitle: event.target.value })}
            className={FIELD}
          />
        </label>
        <ImageField
          subjectId={subjectId}
          value={draft.imageId}
          onChange={(imageId) => set({ imageId })}
        />
        <label className="block text-sm font-medium">
          Unidad
          <select
            value={draft.unitId ?? ""}
            onChange={(event) => set({ unitId: event.target.value || null })}
            className={FIELD}
          >
            <option value="">Sin unidad</option>
            {units.map((unit, at) => (
              <option key={unit.id} value={unit.id}>
                {at + 1}. {unit.title}
              </option>
            ))}
          </select>
        </label>
        <TextField
          subjectId={subjectId}
          value={draft.body}
          onChange={(body) => set({ body })}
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
                  { onSuccess: () => navigate("..", { relative: "path" }) },
                )
              }
              className="rounded-xl px-3 py-2.5 text-sm font-medium text-ink-muted hover:bg-lilac-50"
            >
              Archivar
            </button>
          )}
          <div className="ml-auto flex flex-wrap items-center justify-end gap-3">
            {id && !dirty && saved.version !== base && (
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

function ImageField({
  subjectId,
  value,
  onChange,
}: {
  subjectId: number;
  value: string | null;
  onChange: (id: string | null) => void;
}) {
  const file = useRef<HTMLInputElement>(null);
  const upload = useUpload(subjectId);
  return (
    <div>
      <p className="text-sm font-medium">
        Imagen <span className="text-ink-muted">(opcional)</span>
      </p>
      <div className="mt-1.5 flex flex-wrap items-center gap-3">
        {value && (
          <img
            src={fileUrl(value)}
            alt=""
            className="size-24 rounded-2xl object-cover"
          />
        )}
        <button
          type="button"
          disabled={upload.isPending}
          onClick={() => file.current!.click()}
          className={SECONDARY}
        >
          {value ? "Cambiar imagen" : "Elegir imagen"}
        </button>
        {value && (
          <button type="button" onClick={() => onChange(null)} className={LINK}>
            Quitar
          </button>
        )}
        <input
          ref={file}
          type="file"
          accept={IMAGES}
          hidden
          onChange={(event) => {
            const [picked] = event.target.files ?? [];
            event.target.value = "";
            if (picked)
              upload.mutate(picked, { onSuccess: ({ id }) => onChange(id) });
          }}
        />
      </div>
      {upload.error && (
        <div className="mt-2">
          <Problem error={upload.error} />
        </div>
      )}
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
          const setAt = (at: string | null) =>
            onChange(
              courses.map((one) => (one.id === id ? { ...one, at } : one)),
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
                            },
                          ]
                        : courses.filter((one) => one.id !== id),
                    )
                  }
                  className="size-4 accent-lilac-700"
                />
                {name}
              </label>
              {course?.since && (
                <span className="text-ink-muted">
                  Publicado: {formatDue(course.since)}
                </span>
              )}
              {course && !course.since && (
                <button
                  type="button"
                  onClick={() => setAt(course.at === null ? "" : null)}
                  className="rounded-xl px-3 py-1.5 font-medium text-lilac-700 hover:bg-lilac-50"
                >
                  {course.at === null ? "Programar fecha" : "Sin fecha"}
                </button>
              )}
              {course && !course.since && course.at !== null && (
                <div className="w-full pb-2">
                  <DateField
                    edge="start"
                    label={`Fecha de publicación de ${name}`}
                    value={course.at}
                    onChange={setAt}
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
