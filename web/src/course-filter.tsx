import { useSearchParams } from "react-router";
import type { OfferingSummary } from "./api/types.ts";
import { rotationName } from "./labels.ts";

const segment = (offering: OfferingSummary) =>
  offering.path.slice(offering.path.lastIndexOf("/") + 1);

/** The course in `?curso=nr5z`, if it is one of these. */
export function useCourse(courses: OfferingSummary[]) {
  const curso = useSearchParams()[0].get("curso");
  return courses.find((one) => segment(one) === curso);
}

/** One of the subject's courses, or all of them (undefined) where `all`.
 *  Nothing to choose, nothing shown. */
export function CourseSelect({
  courses,
  value,
  onChange,
  all,
}: {
  courses: OfferingSummary[];
  value: OfferingSummary | undefined;
  onChange: (course: OfferingSummary | undefined) => void;
  all?: boolean;
}) {
  if (courses.length < 2) return null;
  return (
    <select
      aria-label="Curso"
      value={value?.offeringId ?? ""}
      onChange={(event) =>
        onChange(
          courses.find((one) => String(one.offeringId) === event.target.value),
        )
      }
      className="rounded-xl border border-line bg-canvas px-4 py-2.5 text-sm text-ink"
    >
      {all && <option value="">Todos los cursos</option>}
      {courses.map((one) => (
        <option key={one.offeringId} value={one.offeringId}>
          {rotationName(one)}
        </option>
      ))}
    </select>
  );
}

/** The course in the query: a filter, or with `single` the one being edited
 *  (none asked for: the first). */
export function CourseFilter({
  courses,
  single,
}: {
  courses: OfferingSummary[];
  single?: boolean;
}) {
  const [, setParams] = useSearchParams();
  const course = useCourse(courses);
  return (
    <CourseSelect
      courses={courses}
      all={!single}
      value={course ?? (single ? courses[0] : undefined)}
      onChange={(one) =>
        setParams(
          (params) => {
            if (one) params.set("curso", segment(one));
            else params.delete("curso");
            return params;
          },
          { replace: true },
        )
      }
    />
  );
}
