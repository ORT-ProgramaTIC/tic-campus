import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { CARD } from "../activities/page.tsx";
import { FIELD } from "../activities/ui.ts";
import { programQuery, useDeleteUnit, useSaveProgram } from "../api/queries.ts";
import type { OfferingSummary, ResolvedOffering, Unit } from "../api/types.ts";
import { Text } from "../markdown.tsx";
import { Problem } from "../problem.tsx";
import { FormEnd, YearList, type FormProps } from "../year-list.tsx";

/** Dashboard › Programa, and the same on a course's page, which has the title. */
export function ProgramEditor({
  offering: { subjectId, year },
  title,
}: {
  offering: OfferingSummary;
  title?: string;
}) {
  const { data, error } = useQuery(programQuery(subjectId));
  const save = useSaveProgram(subjectId, year);
  const remove = useDeleteUnit(subjectId);
  if (error) return <Problem error={error} />;
  if (!data) return null;
  return (
    <YearList<Unit>
      title={title}
      empty="No hay unidades."
      add="Agregar unidad"
      items={data}
      current={year}
      save={save}
      remove={remove}
      row={(unit, at) => (
        <>
          <UnitTitle number={at + 1} title={unit.title} />
          {unit.contents && (
            <div className="mt-1 text-sm text-ink-muted">
              <Text under={2}>{unit.contents}</Text>
            </div>
          )}
        </>
      )}
      form={(props) => <UnitForm {...props} />}
    />
  );
}

function UnitTitle({ number, title }: { number: number; title: string }) {
  return (
    <h2 className="text-lg font-semibold wrap-break-word">
      <span className="text-lilac-700">Unidad {number}</span> · {title}
    </h2>
  );
}

function UnitForm({ item, onSave, ...end }: FormProps<Unit>) {
  const [title, setTitle] = useState(item?.title ?? "");
  const [contents, setContents] = useState(item?.contents ?? "");
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSave({ title: title.trim(), contents: contents.trim() });
      }}
      className="space-y-4"
    >
      <label className="block text-sm font-medium">
        Título
        <input
          autoFocus
          required
          pattern=".*\S.*"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          className={FIELD}
        />
      </label>
      <label className="block text-sm font-medium">
        Contenidos
        <textarea
          rows={6}
          value={contents}
          onChange={(event) => setContents(event.target.value)}
          className={FIELD}
        />
      </label>
      <FormEnd {...end} />
    </form>
  );
}

/** Materias › Programa: a card per unit, as a student sees it. */
export function ProgramPage({
  offering,
  editing = false,
}: {
  offering: ResolvedOffering;
  editing?: boolean;
}) {
  if (editing)
    return (
      <div className="mt-6">
        <ProgramEditor offering={offering} />
      </div>
    );
  const units = offering.program.filter((one) => !one.hidden);
  if (units.length === 0)
    return <p className="mt-6 text-sm text-ink-muted">No hay unidades.</p>;
  return (
    <ol className="mt-6 space-y-4">
      {units.map((unit, at) => (
        <li key={unit.id} className={CARD}>
          <UnitTitle number={at + 1} title={unit.title} />
          {unit.contents && (
            <div className="mt-3 text-sm text-ink-muted">
              <Text under={2}>{unit.contents}</Text>
            </div>
          )}
        </li>
      ))}
    </ol>
  );
}
