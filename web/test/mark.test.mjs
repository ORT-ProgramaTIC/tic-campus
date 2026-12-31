import assert from "node:assert/strict";
import test from "node:test";
import { formatMark, parseMark } from "../src/activities/mark.ts";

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
