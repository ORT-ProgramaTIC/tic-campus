import type { Findable } from "./api/types.ts";

/** Without accents or capitals. */
const plain = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** What has every word typed in its title or subtitle; those with them all in
 *  the title first. */
export function search<T extends Pick<Findable, "title" | "subtitle">>(
  all: T[],
  typed: string,
): T[] {
  const words = plain(typed).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const has = (text: string) => words.every((word) => text.includes(word));
  const [inTitle, rest] = [[] as T[], [] as T[]];
  for (const one of all) {
    if (has(plain(one.title))) inTitle.push(one);
    else if (has(plain(`${one.title} ${one.subtitle}`))) rest.push(one);
  }
  return [...inTitle, ...rest];
}
