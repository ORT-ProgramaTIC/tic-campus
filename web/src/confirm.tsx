import { useMutation } from "@tanstack/react-query";
import { useRef } from "react";
import { PRIMARY, SECONDARY } from "./activities/ui.ts";
import { Problem } from "./problem.tsx";

/** A button for what cannot be undone: it asks first. */
export function ConfirmButton({
  label,
  question,
  note = "No se puede deshacer.",
  tone = "danger",
  run,
  onDone,
}: {
  label: string;
  question: string;
  /** Under the question. */
  note?: string;
  tone?: "danger" | "primary";
  run: () => Promise<unknown>;
  onDone?: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const change = useMutation({ mutationFn: run });
  return (
    <>
      <button
        type="button"
        onClick={() => {
          change.reset();
          dialog.current?.showModal();
        }}
        className={
          tone === "primary"
            ? PRIMARY
            : "rounded-xl px-3 py-1.5 text-sm font-medium text-red-600 hover:bg-red-50"
        }
      >
        {label}
      </button>
      <dialog
        ref={dialog}
        aria-label={question}
        className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-3xl border border-line bg-card p-6 text-ink backdrop:bg-ink/40"
      >
        <p className="font-semibold wrap-break-word">{question}</p>
        <p className="mt-1 text-sm text-ink-muted">{note}</p>
        {change.error && (
          <div className="mt-3">
            <Problem error={change.error} />
          </div>
        )}
        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={() => dialog.current?.close()}
            className={SECONDARY}
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={change.isPending}
            onClick={() =>
              // The promise, since `mutate`'s callbacks do not run once what
              // was deleted is gone and this with it.
              change.mutateAsync().then(
                () => {
                  dialog.current?.close();
                  onDone?.();
                },
                () => {}, // `change.error` shows it
              )
            }
            className={
              tone === "primary"
                ? PRIMARY
                : "rounded-xl bg-red-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-red-700"
            }
          >
            {label}
          </button>
        </div>
      </dialog>
    </>
  );
}
