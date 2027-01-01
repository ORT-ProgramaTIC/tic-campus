import assert from "node:assert/strict";
import test from "node:test";
import {
  at,
  classDetail,
  currentHalf,
  inHalf,
  ofCourse,
  schoolDay,
} from "../src/areas/timetable.ts";

const slot = (subjectName, more = {}) => ({
  offeringId: 1,
  subjectName,
  offeringName: null,
  courseNames: ["NR4A"],
  kind: "mandatory",
  termKind: "full",
  day: "monday",
  block: 1,
  classroom: "Lab 1",
  teachers: ["Ana Docente", "Leo Otro"],
  mine: null,
  ...more,
});
const names = (slots) => slots.map((one) => one.subjectName);

test("the day is the school's, and a weekend shows Monday", () => {
  // 23:00 of Thursday there, Friday already in UTC.
  assert.deepEqual(schoolDay(new Date("2027-05-07T02:00:00Z")), {
    day: "thursday",
    isToday: true,
  });
  assert.deepEqual(schoolDay(new Date("2027-05-08T15:00:00Z")), {
    day: "monday",
    isToday: false,
  });
});

test("the second half starts after July 25th; what is all year's is in both", () => {
  assert.equal(currentHalf(new Date("2027-07-25T15:00:00Z")), "first");
  assert.equal(currentHalf(new Date("2027-07-26T15:00:00Z")), "second");
  const all = [
    slot("Física"),
    slot("IA", { termKind: "first" }),
    slot("IOT", { termKind: "second" }),
  ];
  assert.deepEqual(names(inHalf(all, "second")), ["Física", "IOT"]);
});

test("a course's block: the seminar wins, Proyecto stays and goes last", () => {
  const all = [
    slot("Proyecto"),
    slot("Física"),
    slot("IA", { kind: "optional" }),
    slot("IOT", { kind: "optional" }),
    slot("Física", { block: 2 }),
    slot("Historia", { courseNames: ["NR4B"] }),
  ];
  const week = ofCourse(all, "NR4A");
  assert.deepEqual(names(at(week, "monday", 1)), ["IA", "IOT", "Proyecto"]);
  assert.deepEqual(names(at(week, "monday", 2)), ["Física"]);
});

test("a class says its teachers, and one's own its courses", () => {
  assert.equal(classDetail(slot("IA")), "Lab 1 · Ana Docente / Leo Otro");
  assert.equal(
    classDetail(slot("IA", { mine: "teacher", courseNames: ["NR4A", "NR4C"] })),
    "Lab 1 · 4A/4C",
  );
  assert.equal(classDetail(slot("IA", { classroom: null, teachers: [] })), "");
});
