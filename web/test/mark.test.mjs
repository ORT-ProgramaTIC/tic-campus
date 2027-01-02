import assert from "node:assert/strict";
import test from "node:test";
import { formatMark, outcomeOf, parseMark } from "../src/activities/mark.ts";

test("a mark is typed with a comma or a dot, from 1 to 10", () => {
  assert.equal(parseMark(" 7,5 "), 7.5);
  assert.equal(parseMark("10"), 10);
  assert.equal(parseMark(" "), null);
  for (const bad of ["0", "10,5", "11", "7,555", "7,", "-3", "ocho", "1e1"]) {
    assert.equal(parseMark(bad), undefined, bad);
  }
  assert.equal(formatMark(7.5), "7,5");
  assert.equal(formatMark(7.53333), "7,53");
  assert.equal(formatMark(null), "");
});

test("what came of an activity", () => {
  const of = (
    type,
    mark,
    { redos = [], open = false, published = true } = {},
  ) =>
    outcomeOf(
      {
        activities: [{ activityId: 1, runId: 5, type, published }],
        student: {
          marks: mark
            ? [{ runId: 5, absent: false, feedback: "", ...mark }]
            : [],
          redos: redos.map((value) => ({ value, covers: [5], feedback: "r" })),
        },
        revisions: open ? [{ runId: 5, answeredAt: null }] : [],
      },
      1,
    );
  const says = (...args) => {
    const one = of(...args);
    return one && [one.label, one.good];
  };
  assert.deepEqual(says("numeric", { value: 6 }), ["6", true]);
  assert.deepEqual(says("numeric", { value: 5.5 }), ["5,5", false]);
  assert.equal(says("numeric"), null);
  assert.equal(says("numeric", { value: 8 }, { published: false }), null);
  assert.deepEqual(says("done", { value: 1 }), ["Hecha", true]);
  // Once published, one not recorded is not done.
  assert.deepEqual(says("done"), ["No hecha", false]);
  assert.deepEqual(says("numeric", { value: 1, absent: true }), [
    "Ausente",
    false,
  ]);
  const redone = { redos: [4, 7] };
  assert.deepEqual(says("numeric", { value: 2 }, redone), [
    "Recuperado: 7",
    true,
  ]);
  assert.equal(of("numeric", { value: 2 }, redone).feedback, "r");
  assert.deepEqual(says("numeric", { value: 2 }, { open: true }), [
    "En revisión",
    null,
  ]);
});
