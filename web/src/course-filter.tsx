import { useSearchParams } from "react-router";
import type { OfferingSummary } from "./api/types.ts";
import { rotationName } from "./labels.ts";

/** `nr5z`, as the query names a course. */
export const segment = (offering: OfferingSummary) =>
  offering.path.slice(offering.path.lastIndexOf("/") + 1);

/** The course in `?curso=nr5z`; undefined is all of them. */
export function useCourse(courses: OfferingSummary[]) {
  const curso = useSearchParams()[0].get("curso");
  return courses.find((one) => segment(one) === curso);
}

/** Narrows a screen to one of the subject's courses, when it has several. */
export function CourseFilter({ courses }: { courses: OfferingSummary[] }) {
  const [, setParams] = useSearchParams();
  const course = useCourse(courses);
  if (courses.length < 2) return null;
  return (
    <select
      aria-label="Curso"
      value={course ? segment(course) : ""}
      onChange={(event) => {
        const { value } = event.target;
        setParams(
          (params) => {
            if (value) params.set("curso", value);
            else params.delete("curso");
            return params;
          },
          { replace: true },
        );
      }}
      className="rounded-xl border border-line bg-canvas px-4 py-2.5 text-sm text-ink"
    >
      <option value="">Todos los cursos</option>
      {courses.map((one) => (
        <option key={one.offeringId} value={segment(one)}>
          {rotationName(one)}
        </option>
      ))}
    </select>
  );
}
