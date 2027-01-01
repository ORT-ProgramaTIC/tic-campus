import type { MarkedActivity, StudentMarks } from "../api/types.ts";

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
