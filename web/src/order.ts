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
  const other = from < 0 ? undefined : list[from + by];
  return other ? movedPast(list, id, other.id) : list;
}

/** `list` with `id` taken to the far side of `other`, which need not be next
 *  to it: a course's page does not show what only another course has. */
export function movedPast<T extends { id: string }>(
  list: T[],
  id: string,
  other: string,
): T[] {
  const from = list.findIndex((one) => one.id === id);
  const to = list.findIndex((one) => one.id === other);
  if (from < 0 || to < 0) return list;
  return list.toSpliced(from, 1).toSpliced(to, 0, list[from]);
}
