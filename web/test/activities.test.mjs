import assert from "node:assert/strict";
import { test } from "node:test";
import {
  BLOCKS,
  blockTime,
  formatDue,
  toInstant,
  toLocal,
} from "../src/activities/dates.ts";
import {
  families,
  stateOf,
  suggestSlug,
  viewOf,
} from "../src/activities/versions.ts";

const make = (id, extra = {}) => ({
  id,
  title: `TP ${id}`,
  version_of: null,
  archived_at: null,
  runs: [],
  ...extra,
});

test("versions stay together, newest first, titles in reading order", () => {
  const list = families([
    make(1, { title: "TP 10" }),
    make(2, { title: "TP 2 viejo" }),
    make(5, { title: "TP 2", version_of: 2 }),
  ]);
  assert.deepEqual(
    list.map((one) => [one.title, one.versions.map((v) => v.id)]),
    [
      ["TP 2", [5, 2]],
      ["TP 10", [1]],
    ],
  );
});

test("a version is this year's by who runs it, or when nobody does yet", () => {
  const now = new Set([7]);
  assert.equal(viewOf(make(1), now), "actuales");
  assert.equal(
    viewOf(make(1, { runs: [{ offering_id: 3 }, { offering_id: 7 }] }), now),
    "actuales",
  );
  assert.equal(
    viewOf(make(1, { runs: [{ offering_id: 3 }] }), now),
    "anteriores",
  );
  assert.equal(viewOf(make(1, { archived_at: "x" }), now), "archivadas");
});

test("a run is a draft until its date, and ended wins", () => {
  const now = new Date("2027-04-01T00:00:00Z");
  const run = (published_at, ended_at = null) => ({ published_at, ended_at });
  assert.equal(stateOf(run(null), now), "Borrador");
  assert.equal(stateOf(run("2027-05-01T00:00:00Z"), now), "Programada");
  assert.equal(stateOf(run("2027-03-01T00:00:00Z"), now), "Publicada");
  assert.equal(stateOf(run("2027-03-01T00:00:00Z", "x"), now), "Terminada");
});

test("repo names come from the title, or from the version before", () => {
  const none = new Set();
  assert.equal(suggestSlug("TP 1: Diseño", "2027", null, none), "tp-1-diseno");
  assert.equal(suggestSlug("2do parcial", "2027", null, none), "do-parcial");
  assert.equal(suggestSlug("¿?", "2027", null, none), "actividad");
  const first = { slug: "tp1", version: "2026" };
  assert.equal(suggestSlug("x", "2027", first, none), "tp1-2027");
  const second = { slug: "tp1-2027", version: "2027" };
  assert.equal(suggestSlug("x", "2027 B", second, none), "tp1-2027-b");
  assert.equal(
    suggestSlug("TP 1", "2027", null, new Set(["tp-1", "tp-1-2"])),
    "tp-1-3",
  );
});

test("a typed date is Buenos Aires time, and nothing until complete", () => {
  assert.equal(
    new Date(toInstant("2027-05-07T23:59")).toISOString(),
    "2027-05-08T02:59:00.000Z",
  );
  assert.equal(toInstant(""), null);
  assert.equal(toInstant("2027-05-07T"), null);
  assert.match(formatDue(toInstant("2027-05-07T23:59")), /^7 may.*23:59$/);
  assert.equal(formatDue(null), "Sin fecha");
  assert.equal(toLocal("2027-05-08T02:59:00Z"), "2027-05-07T23:59");
  assert.equal(toLocal(null), "");
});

test("blocks end 80 minutes after they start, as the api has them", () => {
  assert.deepEqual(
    BLOCKS.map((block) => blockTime(block, "end")),
    ["09:05", "10:40", "12:15", "14:30", "16:00", "17:30"],
  );
  assert.equal(blockTime("07:45", "start"), "07:45");
});
