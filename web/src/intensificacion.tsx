import {
  MapPin,
  Pencil,
  Plus,
  StickyNote,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import {
  useIntensification,
  useMe,
  useSaveIntensification,
} from "./api/queries.ts";
import type {
  IntensificationEntry,
  IntensificationPayload,
  OfferingSummary,
  TeacherOption,
} from "./api/types.ts";
import { blockLabel, formatDay } from "./labels.ts";
import { Modal, Section } from "./ui.tsx";
import { WeekGrid } from "./weekgrid.tsx";
import { addDays, mondayOf, weeksOf } from "./weeks.ts";

/**
 * Intensificación (December and February 2026): which teachers of which
 * offering are in, on which date and period. A student sees their own
 * offerings; a teacher sees all of them and edits any. Everything opens in the
 * cell's popup, since a busy cell does not fit what it holds.
 */

/** How many offerings a grid cell lists before "+N más". */
const CELL_LINES = 2;

/** The offering as a short label: its name, else its courses. */
const courses = (offering: OfferingSummary) =>
  offering.offeringName ?? offering.courseNames.join(" · ");

/** `Programación — NR4A`: an offering told apart from its siblings. */
const label = (offering: OfferingSummary) =>
  `${offering.subjectName} — ${courses(offering)}`;

/** Lowercase with no accents, so "quim" finds Química. */
const fold = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Teachers are always listed by name. */
const byName = (a: string, b: string) => a.localeCompare(b, "es");

/** Today in Buenos Aires, as the api's `YYYY-MM-DD`. */
const today = () =>
  new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);

type Cell = { date: string; block: number };

export function Intensificacion() {
  const query = useIntensification();

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="text-sm text-ink-muted">Diciembre y febrero</p>
        <h1 className="mt-1 text-2xl font-semibold sm:text-3xl">
          Intensificación
        </h1>
      </div>
      {query.isPending ? (
        <div className="h-96 animate-pulse rounded-3xl bg-card" />
      ) : query.isError ? (
        <Notice>{query.error.message}</Notice>
      ) : (
        <Week data={query.data} />
      )}
    </div>
  );
}

function Week({ data }: { data: IntensificationPayload }) {
  const meId = useMe().data!.me.id;
  // "Mine" is what a teacher teaches, or what a student is enrolled in. A
  // tutor has neither, and gets everything with no toggle.
  const mineLabel = data.canEdit
    ? "Mis horarios"
    : data.mine.length > 0
      ? "Mis materias"
      : null;
  const isMine = (entry: IntensificationEntry) =>
    data.canEdit
      ? entry.teachers.some((teacher) => teacher.id === meId)
      : data.mine.includes(entry.offering.offeringId);

  const [chosen, setWeek] = useState<string>();
  const [open, setOpen] = useState<Cell | "new">();
  // Teachers start on everything, students on their own subjects.
  const [onlyMine, setOnlyMine] = useState(!data.canEdit && mineLabel !== null);
  // The offering filter: one option per offering, so Programación NR4A and
  // NR4B are told apart. `undefined` is all of them.
  const [offeringId, setOfferingId] = useState<number>();

  // The toggle and the subject filter only narrow the grid: the popup still
  // shows the whole cell, so a teacher sees who else is there and cannot add a
  // duplicate.
  const visible = (entry: IntensificationEntry) =>
    (!onlyMine || isMine(entry)) &&
    (offeringId === undefined || entry.offering.offeringId === offeringId);
  const offerings = [
    ...new Map(
      data.entries.map((entry) => [entry.offering.offeringId, entry.offering]),
    ).values(),
  ].sort((a, b) => byName(label(a), label(b)));
  const chosenOffering = offerings.find((one) => one.offeringId === offeringId);
  const thisWeek = mondayOf(today());
  const weeks = weeksOf(data.entries.filter(visible));

  // Without editing, the arrows go between the weeks that have something to
  // show; a teacher goes anywhere from this week on, to fill empty weeks.
  const week = data.canEdit
    ? (chosen ?? weeks[0] ?? thisWeek)
    : chosen !== undefined && weeks.includes(chosen)
      ? chosen
      : weeks[0];
  const index = week === undefined ? -1 : weeks.indexOf(week);
  const prev = data.canEdit
    ? week! > thisWeek
      ? addDays(week!, -7)
      : undefined
    : weeks[index - 1];
  const next = data.canEdit ? addDays(week!, 7) : weeks[index + 1];

  const byCell = new Map<string, IntensificationEntry[]>();
  for (const entry of data.entries) {
    const key = `${entry.date}/${entry.block}`;
    byCell.set(key, [...(byCell.get(key) ?? []), entry]);
  }
  const inCell = (cell: Cell) =>
    (byCell.get(`${cell.date}/${cell.block}`) ?? []).sort((a, b) =>
      a.offering.subjectName.localeCompare(b.offering.subjectName, "es"),
    );

  return (
    <Section>
      <div className="mb-6 flex flex-wrap items-center gap-4">
        {mineLabel && (
          <div
            role="group"
            aria-label="Qué horarios ver"
            className="flex overflow-hidden rounded-xl border border-line text-sm font-medium"
          >
            {(
              [
                [false, "Todos"],
                [true, mineLabel],
              ] as const
            ).map(([value, text]) => (
              <button
                key={text}
                type="button"
                aria-pressed={onlyMine === value}
                onClick={() => setOnlyMine(value)}
                className={`px-3 py-2 ${
                  onlyMine === value
                    ? "bg-lilac-500 text-white"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                {text}
              </button>
            ))}
          </div>
        )}
        {offerings.length > 1 && (
          <select
            aria-label="Materia"
            value={offeringId ?? ""}
            onChange={(event) =>
              setOfferingId(
                event.target.value === ""
                  ? undefined
                  : Number(event.target.value),
              )
            }
            className="max-w-full rounded-xl border border-line bg-card px-3 py-2 text-sm font-medium"
          >
            <option value="">Todas las materias</option>
            {offerings.map((one) => (
              <option key={one.offeringId} value={one.offeringId}>
                {label(one)}
              </option>
            ))}
          </select>
        )}
        {data.canEdit && (
          <button
            type="button"
            onClick={() => setOpen("new")}
            className="flex items-center gap-2 rounded-xl bg-lilac-500 px-4 py-2 text-sm font-medium text-white hover:bg-lilac-600 sm:ml-auto"
          >
            <Plus className="size-4" aria-hidden />
            Agregar horario
          </button>
        )}
      </div>
      {week === undefined ? (
        <p className="text-ink-muted">
          {chosenOffering
            ? `No hay horarios de ${label(chosenOffering)}${onlyMine ? " en tus materias" : ""}.`
            : onlyMine
              ? "Todavía no hay horarios de intensificación para tus materias."
              : "Todavía no hay horarios de intensificación."}
        </p>
      ) : (
        <WeekGrid
          title="Horarios"
          week={week}
          onWeek={setWeek}
          prev={prev}
          next={next}
          cell={(date, block, labelled) => {
            const entries = inCell({ date, block }).filter(visible);
            // A teacher's empty cell is a "+" to add there, as in the
            // Cronograma; a past one is left empty.
            if (entries.length === 0 && (!data.canEdit || date < today())) {
              return null;
            }
            return (
              <CellCard
                entries={entries}
                label={labelled ? blockLabel(block) : undefined}
                onOpen={() => setOpen({ date, block })}
              />
            );
          }}
        />
      )}
      {open && (
        <CellDialog
          data={data}
          cell={open === "new" ? undefined : open}
          entries={open === "new" ? [] : inCell(open)}
          onClose={() => setOpen(undefined)}
        />
      )}
    </Section>
  );
}

/** A cell on the grid: up to `CELL_LINES` subjects, then "+N más". */
function CellCard({
  entries,
  label,
  onOpen,
}: {
  entries: IntensificationEntry[];
  label?: string;
  onOpen: () => void;
}) {
  if (entries.length === 0) {
    return (
      <button
        type="button"
        onClick={onOpen}
        aria-label={`Agregar horario${label ? `, ${label}` : ""}`}
        className="flex h-12 w-full items-center justify-center gap-1 rounded-xl border border-dashed border-lilac-300 text-sm text-lilac-700 hover:bg-lilac-50"
      >
        <Plus className="size-4" aria-hidden />
        {label}
      </button>
    );
  }
  const rest = entries.length - CELL_LINES;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full flex-col gap-0.5 rounded-xl bg-lilac-50 p-2 text-left hover:ring-1 hover:ring-lilac-300"
    >
      {label && (
        <span className="px-1.5 pb-1 text-xs font-medium text-lilac-700">
          {label}
        </span>
      )}
      {entries.slice(0, CELL_LINES).map((entry) => (
        <span
          key={entry.id}
          className="flex min-w-0 flex-col rounded-lg bg-card px-1.5 py-1 text-sm"
        >
          <span className="truncate font-medium">
            {entry.offering.subjectName}
          </span>
          <span className="truncate text-xs text-ink-muted">
            {courses(entry.offering)}
          </span>
        </span>
      ))}
      {rest > 0 && (
        <span className="px-1.5 text-xs font-medium text-lilac-700">
          +{rest} más
        </span>
      )}
    </button>
  );
}

/**
 * The cell's popup: everything in it, and for a teacher the edit, delete and
 * add actions. Without a cell (the "Agregar horario" button) it opens straight
 * on the form, which then asks for the date and period too.
 */
function CellDialog({
  data,
  cell,
  entries,
  onClose,
}: {
  data: IntensificationPayload;
  cell: Cell | undefined;
  entries: IntensificationEntry[];
  onClose: () => void;
}) {
  const [editing, setEditing] = useState<IntensificationEntry | "new" | null>(
    cell === undefined || entries.length === 0 ? "new" : null,
  );
  const save = useSaveIntensification();

  return (
    <Modal
      eyebrow={cell ? blockLabel(cell.block) : "Intensificación"}
      title={cell ? formatDay(cell.date) : "Agregar horario"}
      onClose={onClose}
    >
      {data.canEdit && editing !== null ? (
        <EntryForm
          data={data}
          cell={cell}
          entry={editing === "new" ? undefined : editing}
          taken={entries.map((entry) => entry.offering.offeringId)}
          onDone={() =>
            cell && entries.length > 0 ? setEditing(null) : onClose()
          }
          onCancel={() => (entries.length > 0 ? setEditing(null) : onClose())}
        />
      ) : (
        <>
          <ul className="mt-4 flex flex-col gap-3">
            {entries.map((entry) => (
              <li key={entry.id} className="rounded-2xl bg-lilac-50 p-4">
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">
                      {entry.offering.subjectName}
                    </p>
                    <p className="text-sm text-ink-muted">
                      {courses(entry.offering)}
                    </p>
                  </div>
                  {data.canEdit && (
                    <>
                      <IconButton
                        label="Editar"
                        onClick={() => setEditing(entry)}
                      >
                        <Pencil className="size-4" aria-hidden />
                      </IconButton>
                      <IconButton
                        label="Borrar"
                        disabled={save.isPending}
                        onClick={() => {
                          if (
                            window.confirm(
                              `¿Borrar ${entry.offering.subjectName} de este bloque?`,
                            )
                          ) {
                            save.mutate({ kind: "delete", id: entry.id });
                          }
                        }}
                      >
                        <Trash2 className="size-4" aria-hidden />
                      </IconButton>
                    </>
                  )}
                </div>
                <Detail icon={Users}>
                  {entry.teachers
                    .map((teacher) => teacher.name)
                    .sort(byName)
                    .join(" · ")}
                </Detail>
                {entry.ambito && <Detail icon={MapPin}>{entry.ambito}</Detail>}
                {entry.note && (
                  <Detail icon={StickyNote}>
                    <span className="whitespace-pre-line">{entry.note}</span>
                  </Detail>
                )}
              </li>
            ))}
          </ul>
          {save.isError && <ErrorLine>{save.error.message}</ErrorLine>}
          {data.canEdit && (
            <button
              type="button"
              onClick={() => setEditing("new")}
              className="mt-4 flex items-center gap-2 rounded-xl border border-line px-4 py-2 text-sm font-medium hover:bg-lilac-50"
            >
              <Plus className="size-4" aria-hidden />
              Agregar materia
            </button>
          )}
        </>
      )}
    </Modal>
  );
}

/**
 * New or edited entry. **The offering comes first**: picking it pre-loads the
 * teachers who teach it, which can then be removed or added to from everyone
 * teaching this year. An edit keeps its cell and offering — to move one,
 * delete it and add it again.
 */
function EntryForm({
  data,
  cell,
  entry,
  taken,
  onDone,
  onCancel,
}: {
  data: Extract<IntensificationPayload, { canEdit: true }>;
  cell: Cell | undefined;
  entry: IntensificationEntry | undefined;
  taken: number[];
  onDone: () => void;
  onCancel: () => void;
}) {
  const save = useSaveIntensification();
  const [date, setDate] = useState(cell?.date ?? "");
  const [block, setBlock] = useState(cell?.block ?? 1);
  const [search, setSearch] = useState("");
  const [offeringId, setOfferingId] = useState(entry?.offering.offeringId);
  const [teacherIds, setTeacherIds] = useState(
    entry?.teachers.map((teacher) => teacher.id) ?? [],
  );
  const [ambito, setAmbito] = useState(entry?.ambito ?? "");
  const [note, setNote] = useState(entry?.note ?? "");

  const words = fold(search).split(/\s+/).filter(Boolean);
  const offerings = data.offerings.filter((offering) => {
    const text = fold(`${offering.subjectName} ${courses(offering)}`);
    return (
      offering.offeringId === offeringId ||
      words.every((word) => text.includes(word))
    );
  });
  const name = new Map(data.teachers.map((one) => [one.id, one.name]));
  const nameOf = (id: number) =>
    name.get(id) ??
    entry?.teachers.find((one) => one.id === id)?.name ??
    "Docente";

  function pick(id: number) {
    setOfferingId(id);
    setTeacherIds(
      data.teachers
        .filter((teacher) => teacher.offeringIds.includes(id))
        .map((teacher) => teacher.id),
    );
  }

  function submit() {
    const texts = { ambito: ambito.trim() || null, note: note.trim() || null };
    const done = { onSuccess: onDone };
    if (entry) {
      save.mutate(
        { kind: "update", id: entry.id, body: { teacherIds, ...texts } },
        done,
      );
    } else if (offeringId !== undefined) {
      save.mutate(
        {
          kind: "create",
          body: { date, block, offeringId, teacherIds, ...texts },
        },
        done,
      );
    }
  }

  // A new entry is two steps: where and which offering, then who and how.
  // An edit starts on the second, since its cell and offering are fixed.
  const [step, setStep] = useState<1 | 2>(entry ? 2 : 1);
  const offering = data.offerings.find((one) => one.offeringId === offeringId);
  const canNext = offering !== undefined && date !== "";
  const ready = canNext && teacherIds.length > 0;

  const button = "rounded-xl px-4 py-2 text-sm font-medium hover:bg-lilac-50";
  const primary =
    "rounded-xl bg-lilac-500 px-4 py-2 text-sm font-medium text-white hover:bg-lilac-600 disabled:opacity-50";

  if (step === 1) {
    return (
      <form
        className="mt-4 flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (canNext) setStep(2);
        }}
      >
        {!cell && (
          <div className="flex gap-3">
            <Field label="Fecha" className="flex-1">
              <input
                type="date"
                required
                min={today()}
                value={date}
                onChange={(event) => setDate(event.target.value)}
                className={INPUT}
              />
            </Field>
            <Field label="Bloque">
              <select
                value={block}
                onChange={(event) => setBlock(Number(event.target.value))}
                className={INPUT}
              >
                {[1, 2, 3, 4, 5, 6].map((number) => (
                  <option key={number} value={number}>
                    {blockLabel(number)}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        )}

        <Group label="Materia">
          <input
            type="search"
            aria-label="Buscar materia o curso"
            placeholder="Buscar materia o curso…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className={INPUT}
          />
          {/* Buttons, not a `<select size>`: a listbox the search has
              narrowed to one option shows it selected without having chosen
              it, and clicking it then fires no change. */}
          <ul
            aria-label="Materias"
            className="mt-2 flex max-h-52 flex-col gap-1 overflow-y-auto rounded-xl border border-line p-1"
          >
            {offerings.length === 0 && (
              <li className="px-3 py-2 text-sm text-ink-muted">
                Ninguna materia coincide.
              </li>
            )}
            {offerings.map((one) => {
              const there =
                cell !== undefined && taken.includes(one.offeringId);
              const chosen = one.offeringId === offeringId;
              return (
                <li key={one.offeringId}>
                  <button
                    type="button"
                    aria-pressed={chosen}
                    disabled={there}
                    onClick={() => pick(one.offeringId)}
                    onDoubleClick={() => date !== "" && setStep(2)}
                    className={`flex w-full items-baseline gap-2 rounded-lg px-3 py-1.5 text-left text-sm disabled:text-ink-faint ${
                      chosen
                        ? "bg-lilac-500 text-white"
                        : "hover:bg-lilac-50 disabled:hover:bg-transparent"
                    }`}
                  >
                    <span className="font-medium">{one.subjectName}</span>
                    <span
                      className={chosen ? "text-white/80" : "text-ink-muted"}
                    >
                      {courses(one)}
                      {there && " · ya está en este bloque"}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </Group>

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onCancel} className={button}>
            Cancelar
          </button>
          <button type="submit" disabled={!canNext} className={primary}>
            Siguiente
          </button>
        </div>
      </form>
    );
  }

  return (
    <form
      className="mt-4 flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <div className="flex items-start gap-2 rounded-2xl bg-lilac-50 p-4">
        <div className="min-w-0 flex-1">
          <p className="font-semibold">
            {offering?.subjectName ?? entry?.offering.subjectName}
          </p>
          <p className="text-sm text-ink-muted">
            {courses(offering ?? entry!.offering)}
            {!cell && ` · ${formatDay(date)}, ${blockLabel(block)}`}
          </p>
        </div>
        {!entry && (
          <button
            type="button"
            onClick={() => setStep(1)}
            className="text-sm font-medium text-lilac-700 hover:underline"
          >
            Cambiar
          </button>
        )}
      </div>

      <Group label="Docentes">
        {teacherIds.length === 0 ? (
          <p className="text-sm text-ink-muted">
            Sin docentes todavía: agregá al menos uno para guardar.
          </p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {teacherIds
              .toSorted((a, b) => byName(nameOf(a), nameOf(b)))
              .map((id) => (
                <li
                  key={id}
                  className="flex items-center gap-1 rounded-full bg-lilac-100 py-1 pr-1 pl-3 text-sm text-lilac-700"
                >
                  {nameOf(id)}
                  <button
                    type="button"
                    aria-label={`Quitar a ${nameOf(id)}`}
                    onClick={() =>
                      setTeacherIds(teacherIds.filter((one) => one !== id))
                    }
                    className="grid size-6 place-items-center rounded-full hover:bg-lilac-200"
                  >
                    <X className="size-3.5" aria-hidden />
                  </button>
                </li>
              ))}
          </ul>
        )}
        <AddTeacher
          teachers={data.teachers}
          chosen={teacherIds}
          onAdd={(id) => setTeacherIds([...teacherIds, id])}
        />
      </Group>
      <Field label="Ámbito (opcional)">
        <input
          value={ambito}
          maxLength={200}
          placeholder="Aula, laboratorio…"
          onChange={(event) => setAmbito(event.target.value)}
          className={INPUT}
        />
      </Field>
      <Field label="Nota (opcional)">
        <textarea
          value={note}
          maxLength={200}
          rows={2}
          placeholder="Qué traer, a quién está dirigido…"
          onChange={(event) => setNote(event.target.value)}
          className={INPUT}
        />
      </Field>

      {save.isError && <ErrorLine>{save.error.message}</ErrorLine>}

      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={entry ? onCancel : () => setStep(1)}
          className={button}
        >
          {entry ? "Cancelar" : "Atrás"}
        </button>
        <button
          type="submit"
          disabled={!ready || save.isPending}
          className={primary}
        >
          {save.isPending ? "Guardando…" : "Guardar"}
        </button>
      </div>
    </form>
  );
}

/** "Agregar docente…": a select that adds whoever is picked and resets. */
function AddTeacher({
  teachers,
  chosen,
  onAdd,
}: {
  teachers: TeacherOption[];
  chosen: number[];
  onAdd: (id: number) => void;
}) {
  return (
    <select
      value=""
      onChange={(event) => onAdd(Number(event.target.value))}
      aria-label="Agregar docente"
      className={`${INPUT} mt-2`}
    >
      <option value="" disabled>
        Agregar docente…
      </option>
      {teachers
        .filter((teacher) => !chosen.includes(teacher.id))
        .map((teacher) => (
          <option key={teacher.id} value={teacher.id}>
            {teacher.name}
          </option>
        ))}
    </select>
  );
}

const INPUT =
  "w-full rounded-xl border border-line bg-card px-3 py-2 text-sm focus:border-lilac-500 focus:outline-none";

function Field({
  label,
  className = "",
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label className={`flex flex-col gap-1 ${className}`}>
      <span className="text-sm font-medium">{label}</span>
      {children}
    </label>
  );
}

/** A heading over several controls. Not a `<label>`: a click inside a label
 *  is forwarded to its first control, which steals clicks from the rest. */
function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-1">
      <span className="text-sm font-medium">{label}</span>
      {children}
    </div>
  );
}

function Detail({
  icon: Icon,
  children,
}: {
  icon: typeof Users;
  children: ReactNode;
}) {
  return (
    <p className="mt-2 flex items-start gap-2 text-sm">
      <Icon className="mt-0.5 size-4 shrink-0 text-ink-muted" aria-hidden />
      <span className="min-w-0">{children}</span>
    </p>
  );
}

function IconButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className="grid size-8 place-items-center rounded-lg text-ink-muted hover:bg-card hover:text-ink disabled:opacity-50"
    >
      {children}
    </button>
  );
}

function ErrorLine({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="mt-3 text-sm text-red-600">
      {children}
    </p>
  );
}

function Notice({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-3xl border border-line bg-card p-6 text-ink-muted">
      {children}
    </p>
  );
}
