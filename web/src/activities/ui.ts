/** The kit's two buttons and its field (`../../Reference/`), for F52's screens. */
export const PRIMARY =
  "rounded-xl bg-lilac-300 px-5 py-2.5 text-sm font-medium text-ink hover:bg-lilac-500 hover:text-white";
export const SECONDARY =
  "rounded-xl border border-line bg-card px-5 py-2.5 text-sm font-medium text-ink hover:bg-lilac-50";
export const BOX =
  "block rounded-xl border border-line bg-canvas px-4 py-2.5 text-sm font-normal text-ink";
/** Under its label, full width. */
export const FIELD = `mt-1.5 w-full ${BOX}`;
/** A run's state, as `stateOf` names it. */
export const STATE_TONE: Record<string, string> = {
  Oculta: "bg-gray-100 text-gray-700",
  Programada: "bg-amber-50 text-amber-700",
  Publicada: "bg-emerald-50 text-emerald-700",
  // An article's (F8).
  Oculto: "bg-gray-100 text-gray-700",
  Programado: "bg-amber-50 text-amber-700",
  Publicado: "bg-emerald-50 text-emerald-700",
  Terminada: "bg-gray-100 text-ink-muted",
};
