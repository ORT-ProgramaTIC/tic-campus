import assert from "node:assert/strict";
import { test } from "node:test";
import {
  byUnit,
  contentOf,
  homeGroups,
  stateIn,
  unitLabel,
} from "../src/articles/state.ts";

test("a course sees an article once its text and its date are both out", () => {
  const now = new Date("2027-05-01T12:00:00Z");
  const past = "2027-04-01T12:00:00Z";
  assert.equal(stateIn({ published: true }, past, now), "Publicado");
  assert.equal(
    stateIn({ published: true }, "2027-06-01T12:00:00Z", now),
    "Programado",
  );
  assert.equal(stateIn({ published: true }, null, now), "Borrador");
  assert.equal(stateIn({ published: false }, past, now), "Borrador");
});

test("articles go under their year's units, and none is lost", () => {
  const units = [
    { id: "b", year: 2027, title: "Modelado" },
    { id: "a", year: 2027, title: "SQL" },
    { id: "old", year: 2026, title: "Intro" },
  ];
  const at = (id, year, unitId) => ({ id, year, unitId });
  const groups = byUnit(
    [
      at("1", 2027, "a"),
      at("2", 2026, "old"),
      at("3", 2027, null),
      at("4", 2027, "a"),
      at("5", 2027, "old"),
    ],
    units,
  );
  assert.deepEqual(
    groups.map((one) => [
      one.year,
      one.title,
      one.articles.map((a) => a.id).join(""),
    ]),
    [
      [2027, "2. SQL", "14"],
      [2027, "Sin unidad", "35"],
      [2026, "1. Intro", "2"],
    ],
  );
});

test("a copy keeps its unit when this year has one of that name", () => {
  const program = [
    { id: "a27", year: 2027, title: "SQL" },
    { id: "b27", year: 2027, title: "SQL" },
    { id: "a26", year: 2026, title: "Intro" },
    { id: "b26", year: 2026, title: "SQL" },
  ];
  const unit = (unitId) =>
    contentOf(
      { subtitle: "", imageId: null, unitId, draft: null },
      program,
      2027,
    ).unitId;
  assert.equal(unit("b27"), "b27", "its own, whatever another is called");
  assert.equal(unit("b26"), "a27");
  assert.equal(unit("a26"), null);
  assert.equal(unit(null), null);
  assert.equal(unitLabel("b26", program), "2. SQL");
  assert.equal(unitLabel(null, program), "Sin unidad");
});

test("a course's page starts with what has no unit, then the last unit", () => {
  const { loose, units } = homeGroups(
    [
      { slug: "a", unitId: "u1" },
      { slug: "b", unitId: "hidden" },
      { slug: "c", unitId: "u3" },
      { slug: "d", unitId: null },
      { slug: "e", unitId: "u1" },
    ],
    [{ id: "u1" }, { id: "u2" }, { id: "u3" }],
  );
  const slugs = (list) => list.map((one) => one.slug).join("");
  assert.equal(slugs(loose), "bd");
  assert.deepEqual(
    units.map((one) => [one.number, slugs(one.articles)]),
    [
      [3, "c"],
      [1, "ae"],
    ],
  );
});
