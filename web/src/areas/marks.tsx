import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { useState } from "react";
import { Link, useRevalidator } from "react-router";
import {
  courseMarksQuery,
  useCourseMarksChange,
  useSetSection,
} from "../api/queries.ts";
import type { CourseMarks, MyOffering, StudentMarks } from "../api/types.ts";
import { formatMark, markTone } from "../activities/mark.ts";
import { BOX, SECONDARY } from "../activities/ui.ts";
import { surnameFirst } from "../activities/versions.ts";
import { CourseFilter, segment, useCourse } from "../course-filter.tsx";
import { rotationName } from "../labels.ts";
import { Mark } from "./marks-summary.tsx";
import { Problem } from "../problem.tsx";
import { Toggle } from "../toggle.tsx";
import { marksCsv } from "./marks-csv.ts";

const CARD = "rounded-3xl border border-line bg-card p-6";

/** Dashboard › Notas (F55): which of the subject's courses use marks, and how
 *  the students of one of them are doing. Marking is each activity's page. */
export function Marks({ offerings }: { offerings: MyOffering[] }) {
  const marked = offerings.filter((one) => one.marks);
  const course = useCourse(marked) ?? marked[0];
  return (
    <div className="space-y-4">
      <section className={CARD}>
        <h1 className="text-xl font-semibold">Notas</h1>
        <ul className="mt-4 divide-y divide-line rounded-xl border border-line text-sm">
          {offerings.map((one) => (
            <Switch key={one.offeringId} offering={one} />
          ))}
        </ul>
      </section>
      {course && (
        <Overview key={course.offeringId} course={course} courses={marked} />
      )}
    </div>
  );
}

function Switch({ offering }: { offering: MyOffering }) {
  const change = useSetSection(offering.offeringId);
  const { revalidate } = useRevalidator();
  const name = rotationName(offering);
  // What was pressed, until the answer is back.
  const on = change.isPending ? change.variables.on : offering.marks;
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
      <span className="font-medium">{name}</span>
      <Toggle
        label={`Notas de ${name}`}
        hideLabel
        options={[
          { value: "off", label: "Sin notas" },
          { value: "on", label: "Con notas" },
        ]}
        value={on ? "on" : "off"}
        onChange={(value) =>
          change.mutate(
            { section: "marks", on: value === "on" },
            // Revisiones comes and goes with it, from the route's data.
            { onSuccess: () => void revalidate() },
          )
        }
      />
      {change.error && (
        <div className="w-full">
          <Problem error={change.error} />
        </div>
      )}
    </li>
  );
}

function Overview({
  course,
  courses,
}: {
  course: MyOffering;
  courses: MyOffering[];
}) {
  const { data, error } = useQuery(courseMarksQuery(course.offeringId));
  return (
    <section className={CARD}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <h2 className="text-lg font-semibold">{rotationName(course)}</h2>
        <CourseFilter courses={courses} one />
        {data && (
          <>
            <Weight offeringId={course.offeringId} weight={data.weight} />
            <button
              type="button"
              onClick={() => download(data, course)}
              className={`${SECONDARY} inline-flex items-center gap-2`}
            >
              <Download className="size-4" aria-hidden />
              Descargar
            </button>
          </>
        )}
      </div>
      {error && <Problem error={error} />}
      {data && (
        <table className="mt-4 w-full text-sm">
          <thead>
            <tr className="border-b border-line text-ink-muted">
              <th className="py-2 pr-2 text-left font-medium">Estudiante</th>
              <th className={`${NUMBER} ${WIDE} font-medium`}>De clase</th>
              <th className={`${NUMBER} ${WIDE} font-medium`}>Con nota</th>
              <th className={`${NUMBER} font-medium`}>Promedio</th>
              <th className={`${NUMBER} ${WIDE} font-medium`}>Obligatorias</th>
              <th className={`${NUMBER} font-medium`}>Final</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {data.students.map((one) => (
              <Student key={one.id} student={one} course={course} />
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

function download(data: CourseMarks, course: MyOffering) {
  const url = URL.createObjectURL(
    new Blob([marksCsv(data)], { type: "text/csv;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = `Notas ${course.subjectName} ${rotationName(course).replaceAll("/", "-")} ${course.year}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

const NUMBER = "px-2 py-3 text-right tabular-nums";
/** The student's own page has these on a phone. */
const WIDE = "max-sm:hidden";

function Student({
  student,
  course,
}: {
  student: StudentMarks;
  course: MyOffering;
}) {
  const { year } = student;
  return (
    <tr>
      <td className="py-3 pr-2">
        <Link
          to={`${segment(course)}/${student.id}`}
          className="font-medium text-lilac-700 hover:underline"
        >
          {surnameFirst(student)}
        </Link>
        {!student.enrolled && (
          <span className="ml-2 text-ink-muted">Ya no cursa</span>
        )}
      </td>
      <td className={`${NUMBER} ${WIDE}`}>
        {year.total > 0 ? `${formatMark(year.done)}/${year.total}` : "—"}
      </td>
      <td className={`${NUMBER} ${WIDE}`}>{formatMark(year.marked) || "—"}</td>
      <td className={NUMBER}>{formatMark(year.average) || "—"}</td>
      <td className={`${NUMBER} ${WIDE}`}>
        {year.compulsory.total === 0 ? (
          "—"
        ) : (
          <span className="inline-flex">
            <Mark ok={year.compulsory.done === year.compulsory.total} />
          </span>
        )}
      </td>
      <td className={`${NUMBER} font-semibold ${markTone(year.final)}`}>
        {formatMark(year.final) || "—"}
      </td>
    </tr>
  );
}

/** Saved on leaving the field. */
function Weight({
  offeringId,
  weight,
}: {
  offeringId: number;
  weight: number;
}) {
  const [typed, setTyped] = useState(String(weight));
  const change = useCourseMarksChange(offeringId);
  const save = () => {
    const value = Number(typed);
    if (!/^\d{1,3}$/.test(typed.trim()) || value > 100) {
      setTyped(String(weight));
    } else if (value !== weight) {
      change.mutate({
        method: "PUT",
        path: "marks-weight",
        body: { weight: value },
      });
    }
  };
  return (
    <div className="ml-auto">
      <label className="flex items-center gap-2 text-sm">
        Actividades con nota
        <input
          inputMode="numeric"
          maxLength={3}
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          onBlur={save}
          onKeyDown={(event) => event.key === "Enter" && save()}
          className={`${BOX} w-18 text-center`}
        />
        %
      </label>
      {change.error && <Problem error={change.error} />}
    </div>
  );
}
