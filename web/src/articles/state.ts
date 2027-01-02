import type {
  Article,
  ArticleCourse,
  ArticleDetail,
  HomeArticle,
  Unit,
} from "../api/types.ts";

/** Whether a course sees it: its own date, and a text that was published. */
export function stateIn(
  article: Pick<Article, "published">,
  publishedAt: string | null,
  now: Date,
): "Oculto" | "Programado" | "Publicado" {
  if (!article.published || !publishedAt) return "Oculto";
  return new Date(publishedAt) > now ? "Programado" : "Publicado";
}

/** Its courses and, hidden, those of `offeringIds` that do not have it. */
export function everyCourse(
  article: Pick<Article, "courses">,
  offeringIds: number[],
): ArticleCourse[] {
  const missing = offeringIds.filter(
    (id) => !article.courses.some((one) => one.offeringId === id),
  );
  return [
    ...article.courses,
    ...missing.map((offeringId) => ({
      offeringId,
      publishedAt: null,
      runId: null,
      isNew: false,
      optional: false,
    })),
  ].sort((a, b) => a.offeringId - b.offeringId);
}

/** A course's articles and, hidden, the rest of its year's, in their order. */
export function withHidden(
  shown: HomeArticle[],
  library: Article[],
  year: number,
): HomeArticle[] {
  const rest = library.filter((one) => one.year === year && !one.archivedAt);
  return [
    ...rest.map(
      (one) =>
        shown.find((other) => other.slug === one.slug) ?? {
          slug: one.slug,
          title: one.title,
          subtitle: one.subtitle,
          imageId: one.imageId,
          unitId: one.unitId,
          publishedAt: null,
          published: one.published,
          public: false,
          activityId: one.activityId,
          dueAt: null,
          isNew: false,
          optional: false,
        },
    ),
    // Until the library is read, or read again.
    ...shown.filter((one) => !rest.some((other) => other.slug === one.slug)),
  ];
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

export interface Content {
  subtitle: string;
  imageId: string | null;
  unitId: string | null;
  body: string;
}

export const EMPTY: Content = {
  subtitle: "",
  imageId: null,
  unitId: null,
  body: "",
};

/** To edit it in `year`: another year's unit becomes the one of that name. */
export function contentOf(
  found: Pick<ArticleDetail, "subtitle" | "imageId" | "unitId" | "draft">,
  program: Unit[],
  year: number,
): Content {
  const unit = program.find((one) => one.id === found.unitId);
  return {
    subtitle: found.subtitle,
    imageId: found.imageId,
    unitId:
      program.find(
        (one) =>
          one.year === year &&
          (unit?.year === year
            ? one.id === unit.id
            : one.title === unit?.title),
      )?.id ?? null,
    body: found.draft?.body ?? "",
  };
}

/** "2. Consultas SQL", numbered as in its own year's program. */
export function unitLabel(unitId: string | null, program: Unit[]) {
  const unit = program.find((one) => one.id === unitId);
  if (!unit) return "Sin unidad";
  const at = program.filter((one) => one.year === unit.year).indexOf(unit);
  return `${at + 1}. ${unit.title}`;
}

/**
 * A course's page: what has no unit first, then the last unit first, so what
 * the class is at is on top. A unit with nothing to read is only in Programa.
 */
export function homeGroups(articles: HomeArticle[], program: Unit[]) {
  const inUnit = (id: string) => articles.filter((one) => one.unitId === id);
  return {
    loose: articles.filter(
      (one) => !program.some((unit) => unit.id === one.unitId),
    ),
    units: program
      .map((unit, at) => ({ unit, number: at + 1, articles: inUnit(unit.id) }))
      .filter((group) => group.articles.length > 0)
      .reverse(),
  };
}
