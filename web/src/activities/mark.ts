import type { MarkedActivity, OwnMarks, StudentMarks } from "../api/types.ts";

/** A mark as typed, comma or dot. Empty is null; not from 1 to 10 with up to
 *  two decimals, undefined. */
export function parseMark(typed: string): number | null | undefined {
  const text = typed.trim();
  if (text === "") return null;
  if (!/^\d{1,2}([.,]\d{1,2})?$/.test(text)) return undefined;
  const value = Number(text.replace(",", "."));
  return value >= 1 && value <= 10 ? value : undefined;
}

/** With up to two decimals; null is empty. */
export const formatMark = (value: number | null) =>
  value === null ? "" : String(Number(value.toFixed(2))).replace(".", ",");

export const markTone = (value: number | null) =>
  value === null ? "" : value < 6 ? "text-red-600" : "text-emerald-700";

/** What came of an activity, for its own student: nothing while its marks are
 *  not published or it has none. `good` is null while a revision is open. A
 *  class activity has no label: it is a tick or a cross. */
export function outcomeOf(
  { student, activities, revisions }: OwnMarks,
  activityId: number,
): { label: string | null; good: boolean | null; feedback: string } | null {
  const activity = activities.find((one) => one.activityId === activityId);
  if (!student || !activity?.published) return null;
  const { runId, type } = activity;
  const mark = student.marks.find((one) => one.runId === runId);
  // Of two over the same one, the newest counts.
  const redo = student.redos.findLast((one) => one.covers.includes(runId));
  const feedback = (redo ?? mark)?.feedback ?? "";
  if (revisions.some((one) => one.runId === runId && !one.answeredAt))
    return { label: "En revisión", good: null, feedback };
  if (redo)
    return {
      label: `Recuperado: ${formatMark(redo.value)}`,
      good: redo.value >= 6,
      feedback,
    };
  if (mark?.absent) return { label: "Ausente", good: false, feedback };
  const value = mark?.value ?? null;
  if (type === "done") return { label: null, good: value === 1, feedback };
  return value === null
    ? null
    : { label: formatMark(value), good: value >= 6, feedback };
}

/** Whether a student missed some of these or did not pass it. One with no mark
 *  yet says nothing. */
export const needsRetake = (
  { marks }: Pick<StudentMarks, "marks">,
  covered: Pick<MarkedActivity, "runId" | "type">[],
) =>
  covered.some(({ runId, type }) => {
    const mark = marks.find((one) => one.runId === runId);
    if (!mark) return false;
    return (
      mark.absent ||
      (mark.value !== null && mark.value < (type === "numeric" ? 6 : 1))
    );
  });
