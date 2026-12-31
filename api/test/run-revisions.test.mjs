import assert from "node:assert/strict";
import test from "node:test";
import { checkRevision, teamOf } from "../dist/offerings/run-revisions.js";

const team = (...ids) => ({ members: ids.map((user_id) => ({ user_id })) });

test("a request is for one's own team in that run, or for oneself", () => {
  const mine = [
    { runs: [{ id: 1, groups: [team(7, 8), team(9)] }] },
    { runs: [{ id: 2, groups: [team(7, 9)] }] },
  ];
  assert.deepEqual(teamOf(mine, 1, 7), [7, 8]);
  assert.deepEqual(teamOf(mine, 2, 7), [7, 9]);
  // The teams one could still join are not one's own.
  assert.deepEqual(teamOf(mine, 1, 5), [5]);
  assert.deepEqual(teamOf(mine, 3, 7), [7]);
});

test("the reason is one of the list, and Otro says which", () => {
  const ask = (reason, comment = "") => checkRevision({ reason, comment });
  assert.equal(ask("Para aprobar", " ya ").comment, "ya");
  assert.throws(() => ask("Porque sí"), { code: "invalid_body" });
  assert.throws(() => ask("Otro", "  "), { code: "invalid_body" });
  assert.throws(() => checkRevision({ reason: "Otro" }));
});
