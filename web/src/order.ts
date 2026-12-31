/** The up and down buttons, gone at the ends. */
export const ARROW =
  "rounded-xl p-2 text-ink-muted hover:bg-lilac-50 hover:text-lilac-700 disabled:invisible";

/** `list` with the one called `id` a place up (-1) or down (1), if there is one. */
export function moved<T extends { id: string }>(
  list: T[],
  id: string,
  by: -1 | 1,
): T[] {
  const from = list.findIndex((one) => one.id === id);
  const to = from + by;
  if (from < 0 || to < 0 || to >= list.length) return list;
  const next = [...list];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}
