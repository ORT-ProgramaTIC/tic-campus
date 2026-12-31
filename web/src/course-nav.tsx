import { Link } from "react-router";

/** One subject's courses, when there is more than one to choose from. */
export function CourseNav({
  courses,
}: {
  courses: { label: string; to: string; current: boolean }[];
}) {
  if (courses.length < 2) return null;
  return (
    <nav aria-label="Curso" className="mb-3 flex flex-wrap gap-2">
      {courses.map((one) => (
        <Link
          key={one.to}
          to={one.to}
          aria-current={one.current ? "page" : undefined}
          className="rounded-xl px-3 py-1 text-sm aria-[current=page]:bg-lilac-50 aria-[current=page]:text-lilac-700"
        >
          {one.label}
        </Link>
      ))}
    </nav>
  );
}
