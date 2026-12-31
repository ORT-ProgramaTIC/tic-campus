import type { Article, Unit } from "../api/types.ts";

/** Whether a course sees it: its own date, and a text that was published. */
export function stateIn(
  article: Pick<Article, "published">,
  publishedAt: string | null,
  now: Date,
): "Borrador" | "Programado" | "Publicado" {
  if (!article.published || !publishedAt) return "Borrador";
  return new Date(publishedAt) > now ? "Programado" : "Publicado";
}

export interface Group {
  key: string;
  year: number;
  title: string;
  articles: Article[];
}

/** Newest year first, in the order of its program; then those with no unit. */
export function byUnit(articles: Article[], units: Unit[]): Group[] {
  const years = [...new Set(articles.map((one) => one.year))].sort(
    (a, b) => b - a,
  );
  return years
    .flatMap((year) => {
      const mine = articles.filter((one) => one.year === year);
      const program = units.filter((one) => one.year === year);
      return [
        ...program.map((unit, at) => ({
          key: unit.id,
          year,
          title: `${at + 1}. ${unit.title}`,
          articles: mine.filter((one) => one.unitId === unit.id),
        })),
        {
          key: `${year}`,
          year,
          title: "Sin unidad",
          articles: mine.filter(
            (one) => !program.some((unit) => unit.id === one.unitId),
          ),
        },
      ];
    })
    .filter((group) => group.articles.length > 0);
}
