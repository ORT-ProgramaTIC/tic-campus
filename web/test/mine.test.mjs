import assert from "node:assert/strict";
import test from "node:test";
import { groupOf, openTeams } from "../src/activities/mine.ts";

const team = (id, members, accepted_at = null) => ({
  id,
  accepted_at,
  members: members.map((user_id) => ({ user_id })),
});

test("a student joins a team with room, accepted or not", () => {
  const run = {
    groups: [
      team(1, [7, 8]),
      team(2, [9]),
      team(3, [4], "2027-05-01"),
      team(4, [], "2027-05-01"),
    ],
  };
  assert.deepEqual(
    openTeams({ max_team_size: 2 }, run).map((one) => one.id),
    [2, 3],
  );
  assert.equal(groupOf(run, 8).id, 1);
  assert.equal(groupOf(run, 5), undefined);
  assert.equal(groupOf(run, undefined), undefined);
});
