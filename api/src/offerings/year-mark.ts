/**
 * The year's mark (F55): one rule for every subject, the 2026 campus's.
 *
 * Pure, and it counts what it is given: a student's own view passes only the
 * published activities.
 */

export const PASS = 6;
const CAP = 4;

export interface Counted {
  runId: number;
  type: "done" | "numeric";
  compulsory: boolean;
  /** Its marks are published: from then on, one not recorded is not done. */
  published: boolean;
}

export interface YearMark {
  /** Class activities, the compulsory ones apart. A recuperatorio's is a
   *  fraction of one. */
  done: number;
  total: number;
  /** The average of the marked ones. */
  marked: number | null;
  average: number | null;
  /** Null when none counts yet. */
  compulsoryDone: boolean | null;
  final: number | null;
}

export function yearMark(
  /** The marked activities' percentage; the class ones weigh the rest. */
  weight: number,
  activities: Counted[],
  marks: Map<number, number | null>,
  /** Oldest first. */
  redos: { value: number; covers: number[] }[],
): YearMark {
  const redone = new Map(
    redos.flatMap((redo) => redo.covers.map((run) => [run, redo.value])),
  );
  const numbers: number[] = [];
  const done: number[] = [];
  const compulsory: boolean[] = [];
  for (const { runId, type, ...one } of activities) {
    const redo = redone.get(runId);
    const mark = marks.get(runId) ?? null;
    if (type === "numeric") {
      const value = redo ?? mark;
      if (value !== null) numbers.push(value);
    } else if (redo !== undefined || mark !== null || one.published) {
      if (one.compulsory) {
        compulsory.push(redo === undefined ? mark === 1 : redo >= PASS);
      } else done.push(redo === undefined ? (mark ?? 0) : redo / 10);
    }
  }

  const marked = mean(numbers);
  const share = mean(done);
  // Only what there is weighs: with no class activities yet, the marked ones
  // are the whole mark.
  const parts = [
    { value: marked, weight },
    { value: share && share * 10, weight: 100 - weight },
  ].flatMap(({ value, weight }) => (value === null ? [] : { value, weight }));
  const weights = sum(parts.map((one) => one.weight));
  const average = weights
    ? clean(sum(parts.map((one) => one.value * one.weight)) / weights)
    : null;
  const capped =
    numbers.some((value) => value < PASS) || compulsory.includes(false);

  return {
    done: clean(sum(done)),
    total: done.length,
    marked,
    average,
    compulsoryDone: compulsory.length ? !compulsory.includes(false) : null,
    final:
      average === null
        ? null
        : Math.min(Math.max(Math.round(average), 1), capped ? CAP : 10),
  };
}

const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
const mean = (list: number[]) =>
  list.length ? clean(sum(list) / list.length) : null;
/** So 5.499999999999999 is the 5.5 it stands for, and rounds up. */
const clean = (value: number) => Math.round(value * 1e8) / 1e8;
