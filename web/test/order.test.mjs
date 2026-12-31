import assert from "node:assert/strict";
import { test } from "node:test";
import { moved, movedPast } from "../src/order.ts";

test("moving one swaps it with its neighbour, and stops at the ends", () => {
  const list = [{ id: "a" }, { id: "b" }, { id: "c" }];
  const ids = (id, by) =>
    moved(list, id, by)
      .map((one) => one.id)
      .join("");
  assert.equal(ids("a", 1), "bac");
  assert.equal(ids("c", -1), "acb");
  assert.equal(ids("a", -1), "abc");
  assert.equal(ids("c", 1), "abc");
  assert.equal(ids("gone", 1), "abc");
});

test("one is moved past another that is not next to it", () => {
  const list = ["a", "x", "b", "c"].map((id) => ({ id }));
  const ids = (id, other) => movedPast(list, id, other).map((one) => one.id);
  assert.deepEqual(ids("a", "b"), ["x", "b", "a", "c"]);
  assert.deepEqual(ids("b", "a"), ["b", "a", "x", "c"]);
  assert.deepEqual(ids("a", "z"), ["a", "x", "b", "c"]);
});
