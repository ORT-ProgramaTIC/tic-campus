import assert from "node:assert/strict";
import test from "node:test";
import { needsRetake } from "../src/activities/mark.ts";

test("who a recuperatorio starts with: failed or absent", () => {
  const needs = (type, ...marks) =>
    needsRetake({ marks }, [{ runId: 1, type }]);
  assert.equal(needs("numeric", { runId: 1, value: 5.9 }), true);
  assert.equal(needs("numeric", { runId: 1, value: 6 }), false);
  assert.equal(needs("numeric", { runId: 1, value: null, absent: true }), true);
  assert.equal(needs("numeric", { runId: 1, value: null }), false, "unmarked");
  assert.equal(needs("numeric", { runId: 2, value: 1 }), false, "another one");
  assert.equal(needs("done", { runId: 1, value: 1 }), false);
  assert.equal(needs("done", { runId: 1, value: 0 }), true);
});
