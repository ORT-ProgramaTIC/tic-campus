import assert from "node:assert/strict";
import test from "node:test";
import { checkArticle, checkCourse } from "../dist/library/articles.js";
import { checkGrading } from "../dist/library/grading.js";
import { checkRunMark } from "../dist/offerings/run-marks.js";
import { checkMaterial } from "../dist/library/material.js";
import { checkUnits, isUuid } from "../dist/library/program.js";

// What the library accepts from a client, with no database in it. The writes
// themselves are in `db.test.mjs`.

const UUID = "3f2504e0-4f89-11d3-9a0c-0305e82c3301";

test("an article needs a title, and the rest has a default", () => {
  const { title, body, courses, publish, unitId } = checkArticle({
    title: "  JOIN ",
  });
  assert.deepEqual(
    [title, body, courses, publish, unitId],
    ["JOIN", "", [], false, null],
  );
  assert.throws(() => checkArticle({ title: "  " }), /título/);
  assert.throws(() => checkArticle(undefined), /título/);
});

test("an article's ids and dates are checked before the database sees them", () => {
  const bad = (extra) => () => checkArticle({ title: "JOIN", ...extra });
  assert.throws(bad({ unitId: "1" }), /unitId/);
  assert.throws(bad({ imageId: "../../etc" }), /imageId/);
  assert.throws(bad({ courses: "todos" }), /lista/);
  assert.throws(bad({ courses: [{ offeringId: "1" }] }), /curso/);
  assert.throws(
    bad({ courses: [{ offeringId: 1, publishedAt: "mañana" }] }),
    /fecha/,
  );
  assert.throws(bad({ leave: [null] }), /curso/);
  const [course] = checkArticle({
    title: "JOIN",
    courses: [{ offeringId: 1 }],
  }).courses;
  assert.deepEqual(course, { offeringId: 1, publishedAt: null });
  assert.throws(bad({ courses: [{ offeringId: 1, isNew: 1 }] }), /isNew/);
});

test("a program is a list of titled units", () => {
  const units = checkUnits([
    { title: "Unidad 1", contents: "# Variables" },
    { id: UUID, title: "Unidad 2", contents: "" },
  ]);
  assert.equal(units.length, 2);
  assert.equal(units[0].id, undefined, "a new unit carries no id");
  assert.equal(units[1].id, UUID);
  assert.equal(
    units[1].contents,
    "",
    "empty contents is a unit not written yet",
  );
});

test("a unit without a title is refused", () => {
  assert.throws(() => checkUnits([{ contents: "x" }]), /título/);
  assert.throws(() => checkUnits([{ title: "   ", contents: "x" }]), /título/);
});

test("a program that is not a list is refused", () => {
  assert.throws(() => checkUnits(undefined), /lista/);
  assert.throws(() => checkUnits({ units: [] }), /lista/);
  assert.throws(() => checkUnits([null]), /objeto/);
});

test("a unit id that is not a uuid is refused", () => {
  // The id decides whether a unit is updated or created, and an id from another
  // subject would reparent one — `writeProgram` checks that, this checks shape.
  assert.throws(
    () => checkUnits([{ id: "1", title: "U", contents: "" }]),
    /id/,
  );
});

test("isUuid is the shape, not a lookup", () => {
  assert.equal(isUuid(UUID), true);
  assert.equal(isUuid(UUID.toUpperCase()), true);
  assert.equal(isUuid("3f2504e0-4f89-11d3-9a0c"), false);
  assert.equal(isUuid(""), false);
  assert.equal(isUuid(null), false);
});

test("a change to a course is only what it names", () => {
  assert.deepEqual(checkCourse({ isNew: false }), { isNew: false });
  assert.deepEqual(checkCourse({ publishedAt: null }), { publishedAt: null });
  assert.throws(() => checkCourse({}), /nada/);
  assert.throws(() => checkCourse({ optional: "no" }), /optional/);
  assert.throws(() => checkCourse({ publishedAt: "mañana" }), /fecha/);
});

test("a card links to the web and nowhere else", () => {
  const card = (more) => () =>
    checkMaterial([
      {
        type: "Demo",
        title: " D ",
        description: "",
        url: "https://a.test",
        imageId: null,
        ...more,
      },
    ]);
  assert.equal(card()()[0].title, "D");
  assert.throws(card({ url: "javascript:alert(1)" }), /http/);
  assert.throws(card({ url: "a.test" }), /http/);
  assert.throws(card({ type: "Otro" }), /tipo/);
  assert.throws(card({ title: " " }), /título/);
  assert.throws(card({ imageId: "x" }), /imageId/);
  assert.throws(() => checkMaterial({}), /lista/);
});

test("only a done / not done activity can be compulsory", () => {
  const one = (more) => () => checkGrading([{ ...base, ...more }]);
  const base = {
    runId: 1,
    type: "done",
    compulsory: true,
    revisions: true,
    revisionsUntil: null,
  };
  assert.deepEqual(one()(), [base]);
  const until = "2027-06-30T23:59:00-03:00";
  assert.deepEqual(
    one({ revisionsUntil: until })()[0].revisionsUntil,
    new Date(until),
  );
  assert.throws(one({ revisionsUntil: "mañana" }), /fecha/);
  assert.throws(one({ revisions: undefined }), /fecha/);
  assert.throws(one({ type: "numeric" }), /obligatoria/);
  assert.throws(one({ type: null }), /obligatoria/);
  assert.throws(one({ type: "scale" }), /type/);
  assert.throws(one({ runId: "1" }), /runId/);
  assert.throws(() => checkGrading([]), /lista/);
});

test("a mark is what its activity takes, and may be only a comment", () => {
  const mark = (value, type) => checkRunMark({ value, feedback: " a " }, type);
  assert.deepEqual(mark(7.5, "numeric"), {
    value: 7.5,
    absent: false,
    feedback: "a",
  });
  assert.deepEqual(mark(0, "done"), {
    value: 0,
    absent: false,
    feedback: "a",
  });
  assert.equal(mark(null, "done").value, null);
  assert.throws(() => mark(0, "numeric"), /1 a 10/);
  assert.throws(() => mark(7, "done"), /hecha/);
  assert.throws(() => mark(undefined, "numeric"), /número/);
  assert.throws(() => checkRunMark({ value: 7 }, "numeric"), /comentario/);
  const away = (type) =>
    checkRunMark({ value: 7, absent: true, feedback: "" }, type);
  assert.equal(away("numeric").value, null, "the mark is not the client's");
  assert.throws(() => away("done"), /absent/);
});
