import { useQuery } from "@tanstack/react-query";
import { ExternalLink, Link2 } from "lucide-react";
import { useState } from "react";
import { FIELD } from "../activities/ui.ts";
import {
  materialQuery,
  useDeleteMaterial,
  useSaveMaterial,
} from "../api/queries.ts";
import type {
  Material,
  OfferingSummary,
  ResolvedOffering,
} from "../api/types.ts";
import { ImageField } from "../articles/content.tsx";
import { fileUrl } from "../markdown.tsx";
import { Problem } from "../problem.tsx";
import { FormEnd, YearList, type FormProps } from "../year-list.tsx";

/** The previous campus's types and their colours. */
const TONE: Record<Material["type"], string> = {
  Tutorial: "bg-sky-50 text-sky-700",
  Herramienta: "bg-amber-50 text-amber-700",
  Demo: "bg-red-50 text-red-700",
  Bibliografía: "bg-lilac-100 text-lilac-700",
  Extra: "bg-emerald-50 text-emerald-700",
};
const TYPES = Object.keys(TONE) as Material["type"][];

const Type = ({ type }: { type: Material["type"] }) => (
  <span
    className={`w-fit rounded-full px-2.5 py-0.5 text-xs font-medium ${TONE[type]}`}
  >
    {type}
  </span>
);

/** Dashboard › Material, and the same on a course's page, which has the title. */
export function MaterialEditor({
  offering: { subjectId, year },
  title,
}: {
  offering: OfferingSummary;
  title?: string;
}) {
  const { data, error } = useQuery(materialQuery(subjectId));
  const save = useSaveMaterial(subjectId, year);
  const remove = useDeleteMaterial(subjectId);
  if (error) return <Problem error={error} />;
  if (!data) return null;
  return (
    <YearList<Material>
      title={title}
      empty="No hay material."
      add="Agregar material"
      items={data}
      current={year}
      save={save}
      remove={remove}
      row={(one) => (
        <div className="flex gap-4">
          {one.imageId && (
            <img
              src={fileUrl(one.imageId)}
              alt=""
              className="aspect-video h-16 shrink-0 rounded-xl object-cover max-sm:hidden"
            />
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h2 className="min-w-0 font-semibold wrap-break-word">
                {one.title}
              </h2>
              <Type type={one.type} />
            </div>
            {one.description && (
              <p className="mt-1 text-sm wrap-break-word text-ink-muted">
                {one.description}
              </p>
            )}
            <a
              href={one.url}
              target="_blank"
              rel="noreferrer"
              className="mt-1 block text-sm break-all text-lilac-700 hover:underline"
            >
              {one.url}
            </a>
          </div>
        </div>
      )}
      form={(props) => <MaterialForm subjectId={subjectId} {...props} />}
    />
  );
}

function MaterialForm({
  subjectId,
  item,
  onSave,
  ...end
}: FormProps<Material> & { subjectId: number }) {
  const [draft, setDraft] = useState({
    title: item?.title ?? "",
    url: item?.url ?? "",
    type: item?.type ?? "",
    description: item?.description ?? "",
    imageId: item?.imageId ?? null,
  });
  const set = (change: Partial<typeof draft>) =>
    setDraft((now) => ({ ...now, ...change }));
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        // The select is required.
        onSave({ ...draft, type: draft.type as Material["type"] });
      }}
      className="space-y-4"
    >
      <label className="block text-sm font-medium">
        Título
        <input
          autoFocus
          required
          pattern=".*\S.*"
          maxLength={200}
          value={draft.title}
          onChange={(event) => set({ title: event.target.value })}
          className={FIELD}
        />
      </label>
      <label className="block text-sm font-medium">
        Link
        <input
          type="url"
          required
          pattern="https?://.+"
          title="Una dirección que empiece con https://"
          maxLength={2000}
          placeholder="https://"
          value={draft.url}
          onChange={(event) => set({ url: event.target.value.trim() })}
          className={FIELD}
        />
      </label>
      <label className="block text-sm font-medium">
        Tipo
        <select
          required
          value={draft.type}
          onChange={(event) =>
            set({ type: event.target.value as Material["type"] })
          }
          className={FIELD}
        >
          <option value="" disabled>
            Elegir…
          </option>
          {TYPES.map((one) => (
            <option key={one}>{one}</option>
          ))}
        </select>
      </label>
      <label className="block text-sm font-medium">
        Descripción <span className="text-ink-muted">(opcional)</span>
        <textarea
          rows={3}
          maxLength={1000}
          value={draft.description}
          onChange={(event) => set({ description: event.target.value })}
          className={FIELD}
        />
      </label>
      <ImageField
        subjectId={subjectId}
        value={draft.imageId}
        aspect={16 / 9}
        onChange={(imageId) => set({ imageId })}
      />
      <FormEnd {...end} />
    </form>
  );
}

/** Materias › Material: a card per link. */
export function MaterialPage({
  offering,
  editing = false,
}: {
  offering: ResolvedOffering;
  editing?: boolean;
}) {
  if (editing)
    return (
      <div className="mt-6">
        <MaterialEditor offering={offering} />
      </div>
    );
  if (offering.material.length === 0)
    return <p className="mt-6 text-sm text-ink-muted">No hay material.</p>;
  return (
    <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {offering.material.map((one) => (
        <li key={one.id}>
          <a
            href={one.url}
            target="_blank"
            rel="noreferrer"
            className="flex h-full flex-col gap-2 rounded-3xl border border-line bg-card p-4 hover:border-lilac-300 hover:bg-lilac-50"
          >
            {one.imageId ? (
              <img
                src={fileUrl(one.imageId)}
                alt=""
                loading="lazy"
                className="mb-1 aspect-video w-full rounded-2xl object-cover max-sm:hidden"
              />
            ) : (
              <span className="mb-1 grid aspect-video w-full place-items-center rounded-2xl bg-lilac-100 text-lilac-700 max-sm:hidden">
                <Link2 className="size-8" aria-hidden />
              </span>
            )}
            <span className="flex items-center justify-between gap-2">
              <Type type={one.type} />
              <ExternalLink
                className="size-4 shrink-0 text-ink-muted"
                aria-hidden
              />
            </span>
            <span className="font-semibold wrap-break-word">{one.title}</span>
            {one.description && (
              <span className="text-sm wrap-break-word text-ink-muted">
                {one.description}
              </span>
            )}
          </a>
        </li>
      ))}
    </ul>
  );
}
