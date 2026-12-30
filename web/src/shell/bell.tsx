import { Bell as BellIcon } from "lucide-react";

/**
 * Always in the header, every screen size (`navigation-shell.md`). An empty
 * panel for now: the api has notifications (F30), but nothing rings yet.
 * shortcut: no badge and no Personal/Novedades tabs; add them with the first
 * notification kind that campus raises.
 */
export function Bell() {
  return (
    <>
      <button
        type="button"
        popoverTarget="campana"
        aria-label="Notificaciones"
        style={{ anchorName: "--campana" }}
        className="grid size-9 place-items-center rounded-xl text-ink-muted hover:text-ink"
      >
        <BellIcon className="size-5" aria-hidden />
      </button>
      <div
        id="campana"
        popover="auto"
        style={{
          positionAnchor: "--campana",
          top: "anchor(bottom)",
          right: "anchor(right)",
          // Popovers default to `inset: 0`, and that `left: 0` beats `right`.
          left: "auto",
        }}
        className="m-0 mt-1 w-72 rounded-2xl border border-line bg-card p-4 text-sm text-ink-muted shadow-lg"
      >
        No tenés notificaciones.
      </div>
    </>
  );
}
