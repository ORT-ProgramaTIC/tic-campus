import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { Link, useParams } from "react-router";
import {
  activitiesQuery,
  runStudentsQuery,
  useActivityChange,
  useOfferings,
} from "../api/queries.ts";
import type {
  Activity,
  ActivityGroup,
  ActivityRun,
  MyOffering,
  RunStudent,
} from "../api/types.ts";
import { rotationName } from "../labels.ts";
import { Problem } from "../problem.tsx";
import { CARD, Confirm, LINK } from "./page.tsx";
import { BOX, PRIMARY, SECONDARY, STATE_TONE } from "./ui.ts";
import { stateOf, surnameFirst } from "./versions.ts";

export const ROWS =
  "mt-4 divide-y divide-line rounded-xl border border-line text-sm empty:hidden";
export const PILL = "rounded-full px-2.5 py-0.5 text-xs font-medium";

/** Who does an activity in one course: its teams, or each student alone. */
export function TeamsPage({ offerings }: { offerings: MyOffering[] }) {
  const params = useParams();
  const { data, error } = useQuery(activitiesQuery);
  const activity = data?.find(
    (one) =>
      one.id === Number(params.activity) &&
      one.subject_id === offerings[0].subjectId,
  );
  const run = activity?.runs.find((one) => one.id === Number(params.run));

  return (
    <div className="space-y-4">
      <Link
        to="../.."
        relative="path"
        className="inline-flex items-center gap-1.5 text-sm text-ink-muted hover:text-ink"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {activity?.title ?? "Actividad"}
      </Link>
      {error && <Problem error={error} />}
      {data && !run && (
        <p className={`${CARD} text-sm text-ink-muted`}>
          No existe ese curso en la actividad.
        </p>
      )}
      {activity && run && (
        <Run key={run.id} activity={activity} run={run} offerings={offerings} />
      )}
    </div>
  );
}

function Run({
  activity,
  run,
  offerings,
}: {
  activity: Activity;
  run: ActivityRun;
  offerings: MyOffering[];
}) {
  const everyone = useOfferings();
  const students = useQuery(runStudentsQuery(run.id));
  const course = [...offerings, ...(everyone.data ?? [])].find(
    (one) => one.offeringId === run.offering_id,
  );
  const state = stateOf(run, new Date());
  const live = !run.ended_at && !activity.archived_at;
  const team = activity.kind === "team";
  const byId = new Map(students.data?.map((one) => [one.id, one]));
  const groupOf = new Map(
    run.groups.flatMap((group) =>
      group.members.map((one) => [one.user_id, group] as const),
    ),
  );
  const alone = students.data?.filter((one) => !groupOf.has(one.id)) ?? [];
  const givesRepo = activity.resources.length > 0;

  return (
    <>
      <section className={CARD}>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <h1 className="min-w-0 text-xl font-semibold wrap-break-word">
            {team ? "Equipos" : "Estudiantes"} de{" "}
            {course ? rotationName(course) : "otro año"}
          </h1>
          <span className={`${PILL} ${STATE_TONE[state]}`}>{state}</span>
        </div>
        {students.error && <Problem error={students.error} />}
        {team && live && <NewTeam runId={run.id} />}
        {!team && (
          <ul className={ROWS}>
            {students.data?.map((one) => {
              const group = groupOf.get(one.id);
              return (
                <Row key={one.id} student={one}>
                  {group && (
                    // Under the name on a phone, never squeezing it.
                    <div className="min-w-0 empty:hidden max-sm:order-last max-sm:w-full sm:max-w-1/2">
                      <Repo group={group} gives={givesRepo} />
                    </div>
                  )}
                  <Accepted group={group} />
                </Row>
              );
            })}
          </ul>
        )}
      </section>
      {team && alone.length > 0 && (
        <section className={CARD}>
          <h2 className="text-lg font-semibold">Sin equipo</h2>
          <ul className={ROWS}>
            {alone.map((one) => (
              <Row key={one.id} student={one}>
                {live && <Move student={one} groups={run.groups} />}
              </Row>
            ))}
          </ul>
        </section>
      )}
      {team &&
        students.data &&
        run.groups.map((group) => (
          <Team
            key={group.id}
            group={group}
            groups={run.groups}
            students={byId}
            givesRepo={givesRepo}
            live={live}
          />
        ))}
    </>
  );
}

const Row = ({
  student,
  children,
}: {
  student: RunStudent;
  children: ReactNode;
}) => (
  <li className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
    <span className="min-w-0 flex-1 wrap-break-word">
      {surnameFirst(student)}
      {!student.enrolled && (
        <span className="ml-2 text-ink-muted">Ya no cursa</span>
      )}
    </span>
    {children}
  </li>
);

const Accepted = ({ group }: { group?: ActivityGroup }) => (
  <span
    className={`${PILL} ${group?.accepted_at ? STATE_TONE.Publicada : STATE_TONE.Borrador}`}
  >
    {group?.accepted_at ? "Aceptada" : "Sin aceptar"}
  </span>
);

export const RepoLink = ({ url }: { url: string }) => (
  <a
    href={url}
    target="_blank"
    rel="noreferrer"
    className="inline-flex min-w-0 items-center gap-1.5 text-sm text-lilac-700 hover:underline"
  >
    <span className="min-w-0 font-mono break-all">{url.split("/").at(-1)}</span>
    <ExternalLink className="size-4 shrink-0" aria-hidden />
  </a>
);

/** Its repo, or how making it is going. */
export function Repo({
  group,
  gives,
}: {
  group: ActivityGroup;
  gives: boolean;
}) {
  if (group.repo_url) return <RepoLink url={group.repo_url} />;
  if (!gives || !group.accepted_at || group.setup_done_at) return null;
  return group.setup_error ? (
    <span className="text-sm text-red-600">Sin repo: {group.setup_error}</span>
  ) : (
    <span className="text-sm text-ink-muted">Creando el repo…</span>
  );
}

function NewTeam({ runId }: { runId: number }) {
  const [label, setLabel] = useState("");
  const change = useActivityChange();
  const save = (event: FormEvent) => {
    event.preventDefault();
    change.mutate(
      {
        path: `/activity-runs/${runId}/groups`,
        body: { label: label.trim() },
      },
      { onSuccess: () => setLabel("") },
    );
  };
  return (
    <form onSubmit={save} className="mt-4 space-y-3">
      <TeamName value={label} onChange={setLabel}>
        <button type="submit" disabled={change.isPending} className={PRIMARY}>
          Crear equipo
        </button>
      </TeamName>
      {change.error && <Problem error={change.error} />}
    </form>
  );
}

export const TeamName = ({
  value,
  onChange,
  children,
}: {
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
}) => (
  <div className="flex flex-wrap items-end gap-3">
    <label className="min-w-0 flex-1 basis-56 text-sm font-medium">
      Nombre del equipo
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        required
        pattern=".*\S.*"
        maxLength={120}
        className={`${BOX} mt-1.5 w-full`}
      />
    </label>
    {children}
  </div>
);

function Team({
  group,
  groups,
  students,
  givesRepo,
  live,
}: {
  group: ActivityGroup;
  groups: ActivityGroup[];
  students: Map<number, RunStudent>;
  givesRepo: boolean;
  live: boolean;
}) {
  const [label, setLabel] = useState<string | null>(null); // null: not renaming
  const change = useActivityChange();
  const rename = (event: FormEvent) => {
    event.preventDefault();
    change.mutate(
      {
        method: "PATCH",
        path: `/activity-groups/${group.id}`,
        body: { label: label?.trim() },
      },
      { onSuccess: () => setLabel(null) },
    );
  };
  const members = group.members
    .flatMap((one) => students.get(one.user_id) ?? [])
    .sort((a, b) => surnameFirst(a).localeCompare(surnameFirst(b), "es"));

  return (
    <section className={CARD}>
      {label === null ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <h2 className="min-w-0 text-lg font-semibold wrap-break-word">
            {group.label}
          </h2>
          <Accepted group={group} />
          {live && (
            <div className="ml-auto flex">
              <button
                type="button"
                aria-label={`Renombrar ${group.label}`}
                onClick={() => setLabel(group.label ?? "")}
                className={LINK}
              >
                Renombrar
              </button>
              {(!group.accepted_at || group.members.length === 0) && (
                <Confirm
                  label="Borrar"
                  question={`¿Borrar ${group.label}?`}
                  method="DELETE"
                  path={`/activity-groups/${group.id}`}
                />
              )}
            </div>
          )}
        </div>
      ) : (
        <form onSubmit={rename} className="space-y-3">
          <TeamName value={label} onChange={setLabel}>
            <button
              type="button"
              onClick={() => {
                change.reset();
                setLabel(null);
              }}
              className={SECONDARY}
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={change.isPending}
              className={PRIMARY}
            >
              Guardar
            </button>
          </TeamName>
          {change.error && <Problem error={change.error} />}
        </form>
      )}
      <Repo group={group} gives={givesRepo} />
      <ul className={ROWS}>
        {members.map((one) => (
          <Row key={one.id} student={one}>
            {live && <Move student={one} groups={groups} from={group} />}
          </Row>
        ))}
      </ul>
      {members.length === 0 && (
        <p className="mt-4 text-sm text-ink-muted">Sin integrantes</p>
      )}
    </section>
  );
}

/** Puts a student in another team, or in none. */
function Move({
  student,
  groups,
  from,
}: {
  student: RunStudent;
  groups: ActivityGroup[];
  from?: ActivityGroup;
}) {
  const change = useActivityChange();
  // Someone who left the subject can only be taken out.
  const teams = student.enrolled ? groups.filter((one) => one !== from) : [];
  if (!from && teams.length === 0) return null;
  const move = (to: string) =>
    change.mutate(
      to === "none"
        ? {
            method: "DELETE",
            path: `/activity-groups/${from!.id}/members/${student.id}`,
          }
        : {
            path: `/activity-groups/${to}/members`,
            body: { user_id: student.id, move: true },
          },
    );
  return (
    <>
      <select
        aria-label={`Mover a ${surnameFirst(student)}`}
        value=""
        disabled={change.isPending}
        onChange={(event) => move(event.target.value)}
        className="w-36 rounded-xl border border-line bg-canvas px-3 py-1.5 text-sm text-ink"
      >
        <option value="" disabled>
          Mover a…
        </option>
        {teams.map((one) => (
          <option key={one.id} value={one.id}>
            {one.label}
          </option>
        ))}
        {from && <option value="none">Sin equipo</option>}
      </select>
      {change.error && (
        <div className="w-full">
          <Problem error={change.error} />
        </div>
      )}
    </>
  );
}
