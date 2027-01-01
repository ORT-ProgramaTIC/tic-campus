import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useParams } from "react-router";
import { courseMarksQuery, useCourseMarksChange } from "../api/queries.ts";
import type { CourseMarks, MyOffering } from "../api/types.ts";
import { rotationName } from "../labels.ts";
import { Picks } from "../picks.tsx";
import { Problem } from "../problem.tsx";
import { Toggle } from "../toggle.tsx";
import { formatMark, needsRetake } from "./mark.ts";
import { CARD } from "./page.tsx";
import { PRIMARY } from "./ui.ts";
import { surnameFirst } from "./versions.ts";

/** Who sits a recuperatorio in one course (F58): all of it, or some. */
export function SittersPage({ offerings }: { offerings: MyOffering[] }) {
  const { activity, course } = useParams();
  const offering = offerings.find(
    (one) => one.marks && one.offeringId === Number(course),
  );
  const { data, error } = useQuery({
    ...courseMarksQuery(offering?.offeringId ?? 0),
    enabled: !!offering,
  });
  const exam = data?.activities.find(
    (one) => one.activityId === Number(activity) && one.covers,
  );
  return (
    <div className="space-y-4">
      <Link
        to="../.."
        relative="path"
        className="inline-flex items-center gap-1.5 text-sm text-ink-muted hover:text-ink"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {exam?.title ?? "Examen"}
      </Link>
      {error && <Problem error={error} />}
      {(!offering || (data && !exam)) && (
        <p className={`${CARD} text-sm text-ink-muted`}>
          Ese curso no tiene este recuperatorio.
        </p>
      )}
      {offering && data && exam && (
        <Sitters key={exam.runId} course={offering} data={data} exam={exam} />
      )}
    </div>
  );
}

function Sitters({
  course,
  data,
  exam,
}: {
  course: MyOffering;
  data: CourseMarks;
  exam: CourseMarks["activities"][number];
}) {
  const people = data.students.filter((one) => one.enrolled);
  const covered = data.activities.filter((one) =>
    exam.covers!.includes(one.runId),
  );
  const [some, setSome] = useState(!!exam.students);
  const [chosen, setChosen] = useState(
    () =>
      // One who left since cannot be sent again.
      exam.students?.filter((id) => people.some((one) => one.id === id)) ??
      people.filter((one) => needsRetake(one, covered)).map(({ id }) => id),
  );
  const change = useCourseMarksChange(course.offeringId);
  const save = (event: FormEvent) => {
    event.preventDefault();
    change.mutate({
      method: "PUT",
      path: `runs/${exam.runId}/students`,
      body: { students: some ? chosen : null },
    });
  };
  return (
    <form
      onSubmit={save}
      onChange={() => change.reset()}
      className={`${CARD} space-y-5`}
    >
      <h1 className="text-xl font-semibold">
        Estudiantes de {rotationName(course)}
      </h1>
      <Toggle
        label="Quiénes rinden"
        options={[
          { value: "all", label: "Todo el curso" },
          { value: "some", label: "Solo algunos" },
        ]}
        value={some ? "some" : "all"}
        onChange={(value) => setSome(value === "some")}
      />
      {some && (
        <Picks
          legend="Estudiantes"
          missing="Elegí al menos una persona."
          options={people.map((one) => ({
            id: one.id,
            label: surnameFirst(one),
            end: (
              <span className="text-ink-muted max-sm:w-full max-sm:pl-7">
                {covered
                  .map(({ runId, title, type }) => {
                    const mark = one.marks.find((m) => m.runId === runId);
                    return `${title}: ${
                      mark?.absent
                        ? "Ausente"
                        : (mark?.value ?? null) === null
                          ? "—"
                          : type === "numeric"
                            ? formatMark(mark!.value)
                            : mark!.value === 1
                              ? "Hecha"
                              : "No hecha"
                    }`;
                  })
                  .join(" · ")}
              </span>
            ),
          }))}
          value={chosen}
          onChange={setChosen}
        />
      )}
      {change.error && <Problem error={change.error} />}
      <div className="flex items-center justify-end gap-3">
        <span role="status" className="text-sm text-ink-muted">
          {change.isSuccess && "Guardado"}
        </span>
        <button type="submit" disabled={change.isPending} className={PRIMARY}>
          Guardar
        </button>
      </div>
    </form>
  );
}
