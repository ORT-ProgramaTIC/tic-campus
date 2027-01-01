import assert from "node:assert/strict";
import test from "node:test";
import { search } from "../src/search.ts";

test("every word, in the title or the subtitle, accents aside", () => {
  const all = [
    { title: "JOIN", subtitle: "Combinar tablas" },
    { title: "Normalización", subtitle: "" },
    { title: "Tablas y claves", subtitle: "" },
  ];
  const titles = (typed) => search(all, typed).map((one) => one.title);
  assert.deepEqual(titles("NORMALIZACION"), ["Normalización"]);
  assert.deepEqual(titles("tablas"), ["Tablas y claves", "JOIN"]);
  assert.deepEqual(titles("tablas  join"), ["JOIN"]);
  assert.deepEqual(titles("tablas nada"), []);
  assert.deepEqual(titles("  "), []);
});
