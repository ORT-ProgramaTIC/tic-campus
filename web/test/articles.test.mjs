import assert from "node:assert/strict";
import { test } from "node:test";
import {
  byUnit,
  contentOf,
  everyCourse,
  homeGroups,
  withHidden,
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
  assert.equal(stateIn({ published: true }, null, now), "Oculto");
  assert.equal(stateIn({ published: false }, past, now), "Oculto");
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

test("a course without an article has it hidden", () => {
  const has = { offeringId: 2, publishedAt: "x", runId: 7 };
  const courses = everyCourse({ courses: [has] }, [3, 2, 1]);
  assert.deepEqual(
    courses.map((one) => [one.offeringId, one.publishedAt, one.runId]),
    [
      [1, null, null],
      [2, "x", 7],
      [3, null, null],
    ],
  );
  const of = (slug, rest) => ({ slug, year: 2027, archivedAt: null, ...rest });
  const shown = [{ slug: "b", publishedAt: "x" }];
  const library = [
    of("a"),
    of("b"),
    of("old", { year: 2026 }),
    of("gone", { archivedAt: "x" }),
  ];
  assert.deepEqual(
    withHidden(shown, library, 2027).map((one) => [one.slug, one.publishedAt]),
    [
      ["a", null],
      ["b", "x"],
    ],
  );
  assert.deepEqual(withHidden(shown, [], 2027), shown, "while it is read");
});
