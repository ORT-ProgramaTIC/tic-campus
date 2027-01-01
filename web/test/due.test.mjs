import assert from "node:assert/strict";
import test from "node:test";
import { examLabel } from "../src/activities/dates.ts";
import {
  daysLeft,
  monthDays,
  moveMonth,
  runsIn,
  toAccept,
  toMark,
  upcoming,
} from "../src/areas/due.ts";

test("an exam takes the block it starts with", () => {
  assert.match(examLabel("2027-05-07T12:20:00Z"), /^Fecha: .*09:20 a 10:40$/);
  assert.match(examLabel("2027-05-07T12:30:00Z"), /^Fecha: .*09:30$/);
  assert.equal(examLabel(null), "Sin fecha");
});

const NOW = new Date("2027-05-10T15:00:00Z");
const run = (id, due_at, more = {}) => ({
  id,
  offering_id: 1,
  due_at,
  ended_at: null,
  groups: [],
  ...more,
});
const work = (...runs) =>
  runsIn([{ id: 1, archived_at: null, runs }], new Set([1]));
const ids = (list) => list.map((one) => one.run.id);

test("only live activities of the caller's courses, the soonest first", () => {
  assert.deepEqual(ids(work(run(1), run(2, null, { offering_id: 9 }))), [1]);
  const archived = [{ id: 1, archived_at: "x", runs: [run(1)] }];
  assert.deepEqual(runsIn(archived, new Set([1])), []);
  const all = work(
    run(1, "2027-05-20T03:00:00Z"),
    run(2, "2027-05-11T03:00:00Z"),
    run(3, "2027-05-01T03:00:00Z"),
    run(4, null),
    run(5, "2027-05-12T03:00:00Z", { ended_at: "2027-05-09T03:00:00Z" }),
  );
  assert.deepEqual(ids(upcoming(all, NOW)), [2, 1]);
});

test("what the student has not accepted, overdue or not", () => {
  const group = (accepted_at) => [{ accepted_at, members: [{ user_id: 7 }] }];
  const all = work(
    run(1, "2027-05-01T03:00:00Z"),
    run(2, null, { groups: group(null) }),
    run(3, null, { groups: group("2027-05-01") }),
  );
  assert.deepEqual(ids(toAccept(all, 7)), [1, 2]);
});

test("to mark: overdue, marked and with its marks not out", () => {
  const past = "2027-05-01T03:00:00Z";
  const all = work(run(1, past), run(2, past), run(3, past), run(4, null));
  const course = {
    activities: [
      { runId: 1, published: false },
      { runId: 2, published: true },
      { runId: 4, published: false },
    ],
    students: [
      { marks: [{ runId: 1, value: 8 }] },
      { marks: [{ runId: 1, value: null }] },
      { marks: [] },
    ],
  };
  const [one, ...rest] = toMark(all, [course], NOW);
  assert.deepEqual([one.run.id, one.marked, one.total], [1, 1, 3]);
  assert.equal(rest.length, 0);
});

test("days left go by Buenos Aires's calendar", () => {
  // 23:59 that same day there, already the 11th in UTC.
  assert.equal(daysLeft("2027-05-11T02:59:00Z", NOW), "Hoy");
  assert.equal(daysLeft("2027-05-11T10:00:00Z", NOW), "Mañana");
  assert.equal(daysLeft("2027-05-15T12:00:00Z", NOW), "En 5 días");
});

test("a month starts under its weekday, Monday first", () => {
  const may = monthDays("2027-05"); // a Saturday
  assert.deepEqual(may.slice(0, 6), [
    null,
    null,
    null,
    null,
    null,
    "2027-05-01",
  ]);
  assert.equal(may.at(-1), "2027-05-31");
  assert.equal(monthDays("2027-02")[0], "2027-02-01"); // a Monday
  assert.equal(monthDays("2027-02").length, 28);
  assert.equal(monthDays("2027-08").indexOf("2027-08-01"), 6); // a Sunday
  assert.equal(moveMonth("2026-12", 1), "2027-01");
  assert.equal(moveMonth("2027-01", -1), "2026-12");
});
