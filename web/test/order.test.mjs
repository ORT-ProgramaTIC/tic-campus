import assert from "node:assert/strict";
import { test } from "node:test";
import { moved } from "../src/order.ts";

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
