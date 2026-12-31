import assert from "node:assert/strict";
import { test } from "node:test";
import { levelsOf, surnames } from "../src/labels.ts";

const m = (name, surname) => ({ name, surname, track: "backend" });

test("a team reads as its surnames; a shared one gets the initial", () => {
  const team = {
    projectId: 1,
    name: "EcoRiego",
    members: [m("Mora", "García"), m("Lucas", "López"), m("Tomás", "García")],
  };
  assert.equal(surnames(team), "García M. · López · García T.");
});

test("no members, no surname, no team", () => {
  assert.equal(
    surnames({ projectId: 1, name: "EcoRiego", members: [] }),
    "EcoRiego",
  );
  assert.equal(
    surnames({ projectId: 1, name: "X", members: [m("Ana", null)] }),
    "Ana",
  );
  assert.equal(surnames(undefined), "Grupo eliminado");
});

test("an offering's years come from its courses, each once", () => {
  const years = (...courseNames) => levelsOf({ courseNames });
  assert.deepEqual(years("NR4A", "NR4C"), [4]);
  assert.deepEqual(years("NR3A", "NR4A"), [3, 4]);
  assert.deepEqual(years("Taller"), []);
});
