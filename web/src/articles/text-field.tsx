import { Bold, Code, Image, Link2, List } from "lucide-react";
import { useId, useRef, useState } from "react";
import { FIELD } from "../activities/ui.ts";
import { useUpload } from "../api/queries.ts";
import { Text } from "../markdown.tsx";
import { Problem } from "../problem.tsx";
import { Toggle } from "../toggle.tsx";
import { format, type Format } from "./format.ts";
import { imageUrl } from "./view.tsx";

/** What a browser shows and `serveAs` in the api serves as an image. */
export const IMAGES = "image/png,image/jpeg,image/webp,image/gif,image/avif";

const BUTTONS: { kind: Format; label: string; Icon: typeof Bold }[] = [
  { kind: "bold", label: "Negrita", Icon: Bold },
  { kind: "list", label: "Lista", Icon: List },
  { kind: "link", label: "Enlace", Icon: Link2 },
  { kind: "code", label: "Código", Icon: Code },
];
const TOOL = "rounded-lg p-2 text-ink-muted hover:bg-lilac-50 hover:text-ink";

/** An article's Markdown, with buttons for whoever does not write it. */
export function TextField({
  subjectId,
  value,
  onChange,
}: {
  subjectId: number;
  value: string;
  onChange: (value: string) => void;
}) {
  const id = useId();
  const area = useRef<HTMLTextAreaElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState(false);
  const upload = useUpload(subjectId);

  /** As if typed, so Ctrl+Z takes it back. */
  const replace = (from: number, to: number, insert: string) => {
    const field = area.current!;
    field.focus();
    field.setSelectionRange(from, to);
    if (!document.execCommand("insertText", false, insert)) {
      field.setRangeText(insert, from, to, "end");
      onChange(field.value);
    }
  };
  const press = (kind: Format) => {
    const field = area.current!;
    const edit = format(
      kind,
      field.value,
      field.selectionStart,
      field.selectionEnd,
    );
    replace(edit.from, edit.to, edit.insert);
    field.setSelectionRange(edit.start, edit.end);
  };

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <label htmlFor={id} className="text-sm font-medium">
          Texto
        </label>
        <Toggle
          label="Modo"
          hideLabel
          options={[
            { value: "write", label: "Escribir" },
            { value: "preview", label: "Vista previa" },
          ]}
          value={preview ? "preview" : "write"}
          onChange={(mode) => setPreview(mode === "preview")}
        />
      </div>
      {preview && (
        <div className="mt-3 min-h-80 rounded-xl border border-line p-5">
          <Text under={1}>{value}</Text>
        </div>
      )}
      {/* Kept under the preview, for its undo history and its cursor. */}
      <div hidden={preview} className="mt-3">
        <div className="flex gap-1">
          {BUTTONS.map(({ kind, label, Icon }) => (
            <button
              key={kind}
              type="button"
              title={label}
              aria-label={label}
              onClick={() => press(kind)}
              className={TOOL}
            >
              <Icon className="size-4" aria-hidden />
            </button>
          ))}
          <button
            type="button"
            title="Imagen"
            aria-label="Imagen"
            disabled={upload.isPending}
            onClick={() => file.current!.click()}
            className={TOOL}
          >
            <Image className="size-4" aria-hidden />
          </button>
          <input
            ref={file}
            type="file"
            accept={IMAGES}
            hidden
            onChange={async (event) => {
              const [picked] = event.target.files ?? [];
              event.target.value = "";
              if (!picked) return;
              const made = await upload.mutateAsync(picked).catch(() => null);
              const field = area.current;
              // Gone if the page was left meanwhile; `upload.error` shows a
              // refusal.
              if (!made || !field) return;
              const at = field.selectionEnd;
              setPreview(false);
              replace(at, at, `![](${imageUrl(made.id)})`);
            }}
          />
        </div>
        <textarea
          id={id}
          ref={area}
          value={value}
          rows={18}
          onChange={(event) => onChange(event.target.value)}
          className={`${FIELD} font-mono leading-relaxed`}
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
