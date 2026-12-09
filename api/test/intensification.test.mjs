// Intensificación's body checks, with no database (the queries are in
// `db.test.mjs`). The bug this guards: a teacher saving a block nobody can
// read — a Saturday, a seventh period, or a note that swallows the popup.
import assert from "node:assert/strict";
import test from "node:test";
import { checkEntry, checkPatch } from "../dist/offerings/intensification.js";

const GOOD = {
  date: "2027-02-15", // a Monday
  block: 3,
  offeringId: 7,
  teacherIds: [4, 4, 9],
  ambito: "  Lab 3 ",
  note: "",
};

test("a good entry is trimmed, deduplicated and empty text is null", () => {
  assert.deepEqual(checkEntry(GOOD), {
    date: "2027-02-15",
    block: 3,
    offeringId: 7,
    teacherIds: [4, 9],
    ambito: "Lab 3",
    note: null,
  });
});

test("weekends, impossible days and periods outside 1–6 are refused", () => {
  for (const bad of [
    { date: "2027-02-13" }, // Saturday
    { date: "2027-02-30" },
    { date: "15/02/2027" },
    { block: 0 },
    { block: 7 },
    { block: 2.5 },
    { offeringId: "7" },
    { teacherIds: [] },
    { teacherIds: [0] },
    { teacherIds: "4" },
    { ambito: 3 },
    { note: "x".repeat(201) },
  ]) {
    assert.throws(
      () => checkEntry({ ...GOOD, ...bad }),
      { status: 400 },
      JSON.stringify(bad),
    );
  }
});

test("a patch changes only what it names, and never the cell or offering", () => {
  assert.deepEqual(
    checkPatch({ note: " Traer carpeta ", date: "2027-02-16" }),
    {
      note: "Traer carpeta",
    },
  );
  assert.deepEqual(checkPatch({ ambito: null }), { ambito: null });
  assert.throws(() => checkPatch({ teacherIds: [] }), { status: 400 });
});
