import { formatMark } from "../activities/mark.ts";
import { surnameFirst } from "../activities/versions.ts";
import type { CourseMarks } from "../api/types.ts";

/** A course's marks as Excel in es-AR opens them on a double click: a BOM,
 *  `;` between cells and a comma in the decimals. */
export function marksCsv({ activities, students }: CourseMarks): string {
  const titles = new Map(activities.map((one) => [one.runId, one.title]));
  const rows = [
    [
      "Estudiante",
      ...activities.map((one) =>
        one.published ? one.title : `${one.title} (sin publicar)`,
      ),
      "Recuperatorios",
      "De clase",
      "Con nota",
      "Promedio",
      "Obligatorias",
      "Final",
    ],
    ...students.map((student) => {
      const { year, marks } = student;
      const redos = student.redos.filter((one) => one.runId === null);
      return [
        surnameFirst(student) + (student.enrolled ? "" : " (ya no cursa)"),
        ...activities.map(({ runId, type, published }) => {
          const mark = marks.find((one) => one.runId === runId);
          if (mark?.absent) return "Ausente";
          const value = mark?.value ?? null;
          if (type === "numeric") return formatMark(value);
          if (value === null && !published) return "";
          return value === 1 ? "Hecha" : "No hecha";
        }),
        redos
          .map(
            (one) =>
              `${one.title}: ${formatMark(one.value)} (${one.covers
                .flatMap((id) => titles.get(id) ?? [])
                .join(", ")})`,
          )
          .join(" / "),
        // Not `1/2`, which Excel takes for a date.
        year.total > 0 ? `${formatMark(year.done)} de ${year.total}` : "",
        formatMark(year.marked),
        formatMark(year.average),
        year.compulsory.total === 0
          ? ""
          : year.compulsory.done === year.compulsory.total
            ? "Hechas"
            : "Faltan",
        formatMark(year.final),
      ];
    }),
  ];
  return `\uFEFF${rows.map((row) => row.map(cell).join(";")).join("\r\n")}\r\n`;
}

function cell(text: string): string {
  // Whatever starts like a formula would run as one.
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[";\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}
