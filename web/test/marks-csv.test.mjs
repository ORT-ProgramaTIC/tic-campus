import assert from "node:assert/strict";
import test from "node:test";
import { marksCsv } from "../src/areas/marks-csv.ts";

test("a course's marks as a spreadsheet", () => {
  const year = {
    done: 1,
    total: 2,
    marked: 7.5,
    average: 6.255,
    compulsory: { done: 0, total: 1 },
    final: 4,
  };
  const csv = marksCsv({
    activities: [
      { runId: 1, title: 'TP "1"; Modelado', type: "numeric", published: true },
      { runId: 2, title: "=SELECT", type: "done", published: true },
      { runId: 3, title: "Joins", type: "done", published: false },
    ],
    students: [
      {
        name: "Cami",
        surname: "Alumne",
        enrolled: true,
        marks: [
          { runId: 1, value: 4.5 },
          { runId: 2, value: 1 },
        ],
        redos: [{ runId: null, title: "Recu", value: 7, covers: [1] }],
        year,
      },
      {
        name: "Gael",
        surname: null,
        enrolled: false,
        marks: [{ runId: 1, value: 1, absent: true }],
        redos: [],
        year: {
          ...year,
          total: 0,
          marked: null,
          average: null,
          compulsory: { done: 0, total: 0 },
          final: null,
        },
      },
    ],
  });
  assert.deepEqual(csv.split("\r\n"), [
    '\uFEFFEstudiante;"TP ""1""; Modelado";\'=SELECT;Joins (sin publicar);Recuperatorios;De clase;Con nota;Promedio;Obligatorias;Final',
    'Alumne, Cami;4,5;Hecha;;"Recu: 7 (TP ""1""; Modelado)";1 de 2;7,5;6,25;Faltan;4',
    "Gael (ya no cursa);Ausente;No hecha;;;;;;;",
    "",
  ]);
});
