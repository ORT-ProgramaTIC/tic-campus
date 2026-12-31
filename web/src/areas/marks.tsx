import { useSetMarks } from "../api/queries.ts";
import type { MyOffering } from "../api/types.ts";
import { rotationName } from "../labels.ts";
import { Problem } from "../problem.tsx";
import { Toggle } from "../toggle.tsx";

/** Dashboard › Notas (F55): which of the subject's courses use marks. */
export function Marks({ offerings }: { offerings: MyOffering[] }) {
  return (
    <section className="rounded-3xl border border-line bg-card p-6">
      <h1 className="text-xl font-semibold">Notas</h1>
      <ul className="mt-4 divide-y divide-line rounded-xl border border-line text-sm">
        {offerings.map((one) => (
          <Course key={one.offeringId} offering={one} />
        ))}
      </ul>
    </section>
  );
}

function Course({ offering }: { offering: MyOffering }) {
  const change = useSetMarks(offering.offeringId);
  const name = rotationName(offering);
  // What was pressed, until the answer is back.
  const on = change.isPending ? change.variables : offering.marks;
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
        onChange={(value) => change.mutate(value === "on")}
      />
      {change.error && (
        <div className="w-full">
          <Problem error={change.error} />
        </div>
      )}
    </li>
  );
}
