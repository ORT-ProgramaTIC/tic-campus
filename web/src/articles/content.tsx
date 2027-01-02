import { useEffect, useRef, useState } from "react";
import { useBlocker } from "react-router";
import { LINK } from "../activities/page.tsx";
import { FIELD, SECONDARY } from "../activities/ui.ts";
import { useUpload } from "../api/queries.ts";
import type { Unit } from "../api/types.ts";
import { fileUrl } from "../markdown.tsx";
import { Problem } from "../problem.tsx";
import { CropDialog } from "./crop.tsx";
import type { Content } from "./state.ts";
import { IMAGES, TextField } from "./text-field.tsx";

/** What an article and an activity's instructions are both made of. */
export function ContentFields({
  subjectId,
  units,
  value,
  onChange,
}: {
  subjectId: number;
  /** This year's program. */
  units: Unit[];
  value: Content;
  /** Only what changed: an upload can finish after more was typed. */
  onChange: (change: Partial<Content>) => void;
}) {
  return (
    <>
      <label className="block text-sm font-medium">
        Subtítulo <span className="text-ink-muted">(opcional)</span>
        <input
          maxLength={300}
          value={value.subtitle}
          onChange={(event) => onChange({ subtitle: event.target.value })}
          className={FIELD}
        />
      </label>
      <ImageField
        subjectId={subjectId}
        value={value.imageId}
        onChange={(imageId) => onChange({ imageId })}
      />
      <label className="block text-sm font-medium">
        Unidad
        <select
          value={value.unitId ?? ""}
          onChange={(event) => onChange({ unitId: event.target.value || null })}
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
        value={value.body}
        onChange={(body) => onChange({ body })}
      />
    </>
  );
}

/** Asks before leaving with work unsaved; set the ref to leave without. */
export function useUnsaved(dirty: boolean) {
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
  return leaving;
}

export function ImageField({
  subjectId,
  value,
  onChange,
  aspect = 1,
}: {
  subjectId: number;
  value: string | null;
  /** The shape it is shown in. */
  aspect?: number;
  onChange: (id: string | null) => void;
}) {
  const file = useRef<HTMLInputElement>(null);
  const upload = useUpload(subjectId);
  const [picked, setPicked] = useState<File | null>(null);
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
            style={{ aspectRatio: aspect }}
            className="h-24 rounded-2xl object-cover"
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
            setPicked(event.target.files?.[0] ?? null);
            event.target.value = "";
          }}
        />
      </div>
      {picked && (
        <CropDialog
          file={picked}
          aspect={aspect}
          onClose={() => setPicked(null)}
          onCrop={(cropped) => {
            setPicked(null);
            upload.mutate(cropped, { onSuccess: ({ id }) => onChange(id) });
          }}
        />
      )}
      {upload.error && (
        <div className="mt-2">
          <Problem error={upload.error} />
        </div>
      )}
    </div>
  );
}
