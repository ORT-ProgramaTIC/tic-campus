import {
  Bold,
  Code,
  Image,
  Italic,
  Link2,
  List,
  ListOrdered,
  Paperclip,
  TriangleAlert,
  Workflow,
} from "lucide-react";
import { useId, useRef, useState } from "react";
import { FIELD } from "../activities/ui.ts";
import { useUpload } from "../api/queries.ts";
import { fileUrl, Text } from "../markdown.tsx";
import { POPOVER } from "../panel.tsx";
import { Problem } from "../problem.tsx";
import { Toggle } from "../toggle.tsx";
import { format, type Format } from "./format.ts";

/** What a browser shows and `serveAs` in the api serves as an image. */
export const IMAGES = "image/png,image/jpeg,image/webp,image/gif,image/avif";

const BUTTONS: { kind: Format; label: string; Icon: typeof Bold }[] = [
  { kind: "bold", label: "Negrita", Icon: Bold },
  { kind: "italic", label: "Cursiva", Icon: Italic },
  { kind: "list", label: "Lista", Icon: List },
  { kind: "numbers", label: "Lista numerada", Icon: ListOrdered },
  { kind: "link", label: "Enlace", Icon: Link2 },
  { kind: "code", label: "Código", Icon: Code },
  { kind: "box", label: "Recuadro", Icon: TriangleAlert },
  { kind: "diagram", label: "Diagrama", Icon: Workflow },
];
/** By highlight.js's names, which is what colors them. */
const LANGUAGES: [string | undefined, string][] = [
  [undefined, "En línea"],
  ["python", "Python"],
  ["javascript", "JavaScript"],
  ["typescript", "TypeScript"],
  ["html", "HTML"],
  ["css", "CSS"],
  ["sql", "SQL"],
  ["csharp", "C#"],
  ["java", "Java"],
  ["cpp", "C++"],
  ["bash", "Bash"],
  ["json", "JSON"],
  ["", "Sin lenguaje"],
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
  // `useId`'s own characters are not valid in an anchor's name.
  const menu = `codigo-${id.replace(/\W/g, "")}`;
  const area = useRef<HTMLTextAreaElement>(null);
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
  const press = (kind: Format, language?: string) => {
    const field = area.current!;
    const edit = format(
      kind,
      field.value,
      field.selectionStart,
      field.selectionEnd,
      language,
    );
    replace(edit.from, edit.to, edit.insert);
    field.setSelectionRange(edit.start, edit.end);
  };

  const attach = async (file: File, before: (file: File) => string) => {
    const made = await upload.mutateAsync(file).catch(() => null);
    const field = area.current;
    // Gone if the page was left meanwhile; `upload.error` shows a refusal.
    if (!made || !field) return;
    const at = field.selectionEnd;
    setPreview(false);
    replace(at, at, `${before(file)}(${fileUrl(made.id)})`);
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
        <div className="flex flex-wrap gap-1">
          {BUTTONS.map(({ kind, label, Icon }) => (
            <button
              key={kind}
              type="button"
              title={label}
              aria-label={label}
              {...(kind === "code"
                ? {
                    popoverTarget: menu,
                    style: { anchorName: `--${menu}` },
                  }
                : { onClick: () => press(kind) })}
              className={TOOL}
            >
              <Icon className="size-4" aria-hidden />
            </button>
          ))}
          <div
            id={menu}
            popover="auto"
            style={{
              positionAnchor: `--${menu}`,
              top: "anchor(bottom)",
              left: "anchor(left)",
              // The browser's 0 would win once flipped.
              right: "auto",
              bottom: "auto",
              positionTryFallbacks:
                "flip-inline, flip-block, flip-block flip-inline",
            }}
            className={`${POPOVER} max-h-[50vh] w-44 overflow-y-auto bg-card p-2 text-ink`}
          >
            {LANGUAGES.map(([language, label]) => (
              <button
                key={label}
                type="button"
                onClick={() => {
                  document.getElementById(menu)?.hidePopover();
                  press("code", language);
                }}
                className="block w-full rounded-xl px-3 py-2 text-left text-sm hover:bg-lilac-50"
              >
                {label}
              </button>
            ))}
          </div>
          <Attach
            label="Imagen"
            Icon={Image}
            accept={IMAGES}
            disabled={upload.isPending}
            onPick={(file) => attach(file, () => "![]")}
          />
          <Attach
            label="Archivo"
            Icon={Paperclip}
            disabled={upload.isPending}
            onPick={(file) =>
              attach(
                file,
                ({ name }) => `[Descargar ${name.replace(/[[\]\\]/g, "")}]`,
              )
            }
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

function Attach({
  label,
  Icon,
  accept,
  disabled,
  onPick,
}: {
  label: string;
  Icon: typeof Bold;
  accept?: string;
  disabled: boolean;
  onPick: (file: File) => void;
}) {
  const file = useRef<HTMLInputElement>(null);
  return (
    <>
      <button
        type="button"
        title={label}
        aria-label={label}
        disabled={disabled}
        onClick={() => file.current!.click()}
        className={TOOL}
      >
        <Icon className="size-4" aria-hidden />
      </button>
      <input
        ref={file}
        type="file"
        accept={accept}
        hidden
        onChange={(event) => {
          const [picked] = event.target.files ?? [];
          event.target.value = "";
          if (picked) onPick(picked);
        }}
      />
    </>
  );
}
