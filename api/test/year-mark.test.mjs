import assert from "node:assert/strict";
import test from "node:test";
import { yearMark } from "../dist/offerings/year-mark.js";

const tp = (runId) => ({
  runId,
  type: "numeric",
  compulsory: false,
  published: true,
});
const clase = (runId, more) => ({
  runId,
  type: "done",
  compulsory: false,
  published: true,
  ...more,
});
const mark = (activities, marks, redos = [], weight = 70) =>
  yearMark(weight, activities, new Map(marks), redos);

const TEN = Array.from({ length: 10 }, (_, i) => clase(10 + i));
const EIGHT = TEN.slice(0, 8).map((one) => [one.runId, 1]);
const TPS = [tp(1), tp(2), tp(3)];

test("both parts weigh, and a failed one caps the mark at 4", () => {
  const failed = mark([...TPS, ...TEN], [[1, 8], [2, 9], [3, 5], ...EIGHT]);
  assert.equal(failed.done, 8);
  assert.equal(failed.total, 10);
  assert.equal(failed.average?.toFixed(2), "7.53");
  assert.equal(failed.parts.done?.toFixed(2), "2.40");
  assert.deepEqual(failed.passed, { done: 2, total: 3 });
  assert.equal(failed.final, 4);
  const passed = mark([...TPS, ...TEN], [[1, 8], [2, 9], [3, 6], ...EIGHT]);
  assert.equal(passed.final, 8);
});

test("nothing counting yet is no mark, and one part alone is the whole", () => {
  assert.equal(mark([], []).final, null);
  assert.equal(mark([tp(1)], []).final, null, "unmarked is left out");
  assert.equal(mark([tp(1)], [[1, 7]]).average, 7);
  assert.equal(mark([clase(1)], [[1, 1]]).average, 10);
  assert.equal(mark([clase(1)], [[1, 0]]).final, 1, "never below 1");
  assert.equal(mark([clase(1)], [[1, 1]], [], 100).final, null);
});

test("a class activity not recorded is not done once published", () => {
  const two = (published) =>
    mark([clase(1), clase(2, { published })], [[1, 1]]);
  assert.equal(two(false).total, 1);
  assert.equal(two(true).total, 2);
  assert.equal(two(true).average, 5);
  const must = (published) =>
    mark([tp(1), clase(2, { compulsory: true, published })], [[1, 9]]);
  assert.deepEqual([must(false).compulsory.total, must(false).final], [0, 9]);
  assert.deepEqual(
    [must(true).compulsory, must(true).final],
    [{ done: 0, total: 1 }, 4],
  );
});

test("a recuperatorio always replaces, higher or lower", () => {
  const redo = (value) => [{ value, covers: [1] }];
  assert.equal(mark([tp(1)], [[1, 4]], redo(8)).final, 8);
  assert.equal(mark([tp(1)], [[1, 9]], redo(7)).final, 7);
  assert.equal(mark([tp(1)], [[1, 9]], redo(5)).final, 4);
  assert.equal(mark([tp(1)], [], redo(8)).final, 8, "over a blank");
  const half = mark([clase(1), clase(2)], [[2, 1]], redo(7));
  assert.deepEqual([half.done, half.average], [1, 8.5]);
  const must = [tp(2), clase(1, { compulsory: true })];
  assert.equal(mark(must, [[2, 9]], redo(6)).final, 9);
  assert.equal(mark(must, [[2, 9]], redo(5)).final, 4, "stays not done");
  assert.equal(
    mark([tp(1)], [], [...redo(4), ...redo(8)]).final,
    8,
    "the newest",
  );
});

test("a half rounds up", () => {
  assert.equal(
    mark(
      [tp(1), tp(2)],
      [
        [1, 6],
        [2, 7],
      ],
    ).final,
    7,
  );
  assert.equal(
    mark(
      [tp(1), clase(2), clase(3)],
      [
        [1, 6],
        [2, 1],
      ],
      [],
      50,
    ).average,
    5.5,
  );
});
