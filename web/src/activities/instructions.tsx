import { useQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import {
  articleQuery,
  programQuery,
  useOfferings,
  useSaveInstructions,
} from "../api/queries.ts";
import type {
  Activity,
  Article,
  ArticleDetail,
  MyOffering,
  Unit,
} from "../api/types.ts";
import { ContentFields, useUnsaved } from "../articles/content.tsx";
import {
  contentOf,
  EMPTY,
  unitLabel,
  type Content,
} from "../articles/state.ts";
import { fileUrl, Text } from "../markdown.tsx";
import { Problem } from "../problem.tsx";
import { CARD } from "./page.tsx";
import { PRIMARY, SECONDARY } from "./ui.ts";

/**
 * What an activity says, to edit in `year` or to copy into a new version. One
 * made in BurocraTIC has only its description. Undefined while it loads.
 */
export function useInstructions(
  subjectId: number,
  year: number,
  activity: Activity | null,
  articles: Article[],
  program: Unit[],
): { content?: Content; article?: ArticleDetail; error: Error | null } {
  const id = articles.find((one) => one.activityId === activity?.id)?.id;
  const { data, error } = useQuery({
    ...articleQuery(subjectId, id ?? ""),
    enabled: !!activity && id !== undefined,
  });
  if (!activity) return { content: EMPTY, error: null };
  if (!id)
    return { content: { ...EMPTY, body: activity.description }, error: null };
  return {
    content: data && contentOf(data, program, year),
    article: data,
    error,
  };
}

/** The activity page's own section for them: read, and edited in place. */
export function Instructions({
  exam,
  activity,
  offerings,
  article: listed,
}: {
  exam: boolean;
  activity: Activity;
  offerings: MyOffering[];
  article: Article | undefined;
}) {
  const { subjectId, year } = offerings[0];
  const [editing, setEditing] = useState(false);
  const program = useQuery(programQuery(subjectId));
  const { content, article, error } = useInstructions(
    subjectId,
    year,
    activity,
    listed ? [listed] : [],
    program.data ?? [],
  );
  const failed = error ?? program.error;
  // A past year's keep what they were taught with (F8).
  const everyone = useOfferings();
  const thisYear = listed
    ? listed.year === year
    : activity.runs.length === 0 ||
      activity.runs.some((run) =>
        everyone.data?.some((one) => one.offeringId === run.offering_id),
      );
  const open = !activity.archived_at && thisYear;

  return (
    <section className={CARD}>
      <h2 className="text-lg font-semibold">
        {exam ? "Temario" : "Instrucciones"}
      </h2>
      {failed && <Problem error={failed} />}
      {content && program.data && !editing && (
        <>
          <p className="mt-1 text-sm text-ink-muted">
            {unitLabel(listed?.unitId ?? null, program.data)}
          </p>
          {(content.imageId || content.subtitle) && (
            <div className="mt-4 flex items-center gap-4">
              {content.imageId && (
                <img
                  src={fileUrl(content.imageId)}
                  alt=""
                  className="size-24 shrink-0 rounded-2xl object-cover"
                />
              )}
              <p className="min-w-0 wrap-break-word">{content.subtitle}</p>
            </div>
          )}
          <div className="mt-4">
            {content.body.trim() ? (
              <Text under={2}>{content.body}</Text>
            ) : (
              <p className="text-sm text-ink-muted">
                {exam ? "Sin temario" : "Sin instrucciones"}
              </p>
            )}
          </div>
          {open && (
            <button
              type="button"
              aria-label={exam ? "Editar temario" : "Editar instrucciones"}
              onClick={() => setEditing(true)}
              className={`${SECONDARY} mt-4`}
            >
              Editar
            </button>
          )}
        </>
      )}
      {content && program.data && editing && (
        <InstructionsForm
          activity={activity}
          units={program.data.filter((one) => one.year === year)}
          initial={content}
          base={article?.draft?.id ?? null}
          close={() => setEditing(false)}
        />
      )}
    </section>
  );
}

function InstructionsForm({
  activity,
  units,
  initial,
  base,
  close,
}: {
  activity: Activity;
  units: Unit[];
  initial: Content;
  base: string | null;
  close: () => void;
}) {
  const [draft, setDraft] = useState(initial);
  // As it was on opening: a read meanwhile must not hide a colleague's save.
  const [baseVersionId] = useState(base);
  const save = useSaveInstructions(activity.subject_id);
  useUnsaved(JSON.stringify(draft) !== JSON.stringify(initial));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate(
      { activityId: activity.id, body: { ...draft, baseVersionId } },
      { onSuccess: close },
    );
  };
  return (
    <form onSubmit={submit} className="mt-4 space-y-5">
      <ContentFields
        subjectId={activity.subject_id}
        units={units}
        value={draft}
        onChange={(change) => setDraft((now) => ({ ...now, ...change }))}
      />
      {save.error && <Problem error={save.error} />}
      <div className="flex justify-end gap-3">
        <button type="button" onClick={close} className={SECONDARY}>
          Cancelar
        </button>
        <button type="submit" disabled={save.isPending} className={PRIMARY}>
          Guardar
        </button>
      </div>
    </form>
  );
}
