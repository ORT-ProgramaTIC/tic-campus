import { useQuery } from "@tanstack/react-query";
import { LoaderCircle } from "lucide-react";
import { useState, type FormEvent } from "react";
import { myActivitiesQuery, useMyTeamChange } from "../api/queries.ts";
import type { ActivityRun, MyActivity, MyGroup } from "../api/types.ts";
import { ConfirmButton } from "../confirm.tsx";
import { Problem } from "../problem.tsx";
import { groupOf, openTeams } from "./mine.ts";
import { RepoLink, TeamName } from "./teams.tsx";
import { PRIMARY, SECONDARY } from "./ui.ts";
import { surnameFirst } from "./versions.ts";

/** What a student does with an activity: their team, accepting, their repo (F53). */
export function ActivityBox({
  activity,
  run,
  me,
}: {
  activity: MyActivity;
  run: ActivityRun<MyGroup>;
  me: number;
}) {
  const change = useMyTeamChange(run.id);
  const accept = useMyTeamChange(run.id);
  const own = groupOf(run, me);
  const team = activity.kind === "team";
  const live = !run.ended_at && !activity.archived_at;
  const accepted = !!own?.accepted_at;
  const waiting = accepted && activity.resources.length > 0 && !own.repo_url;
  // tic-registry's syncer makes the repo in seconds; the interval stops in a tab
  // out of sight, so coming back asks again.
  const { dataUpdatedAt } = useQuery({
    ...myActivitiesQuery,
    refetchInterval: waiting ? 5_000 : false,
    refetchOnWindowFocus: true,
  });
  const late = waiting && dataUpdatedAt - Date.parse(own.accepted_at!) > 60_000;

  // Nothing to do and nothing to show.
  if (!own && !live) return null;
  if (accepted && !team && !waiting && !own.repo_url) return null;

  return (
    <section
      aria-label="Tu entrega"
      className="space-y-4 border-b border-line pb-8"
    >
      {team && own && (
        <div>
          <h2 className="font-semibold wrap-break-word">{own.label}</h2>
          <Members group={own} />
        </div>
      )}
      {own?.repo_url && <RepoLink url={own.repo_url} />}
      {waiting && (
        <p
          role="status"
          className="flex items-center gap-2 text-sm text-ink-muted"
        >
          <LoaderCircle className="size-4 shrink-0 animate-spin" aria-hidden />
          {late
            ? "El repositorio está tardando. Avisale a tu docente si no aparece."
            : "Creando el repositorio…"}
        </p>
      )}
      {live && !accepted && (own || !team) && (
        <div className="flex flex-wrap gap-3">
          <ConfirmButton
            tone="primary"
            label="Aceptar"
            question={`¿Aceptar ${activity.title}?`}
            note={
              team
                ? "Vale para todo el equipo y no se puede deshacer."
                : undefined
            }
            run={() => accept.mutateAsync({ method: "POST", path: "accept" })}
          />
          {own && team && activity.students_form_teams && (
            <button
              type="button"
              disabled={change.isPending}
              onClick={() => change.mutate({ method: "DELETE", path: "team" })}
              className={SECONDARY}
            >
              Salir del equipo
            </button>
          )}
        </div>
      )}
      {live && team && !own && !activity.students_form_teams && (
        <p className="text-sm">Todavía no tenés equipo</p>
      )}
      {live && team && !own && activity.students_form_teams && (
        <FindTeam teams={openTeams(activity, run)} change={change} />
      )}
      {change.error && <Problem error={change.error} />}
    </section>
  );
}

const Members = ({ group }: { group: MyGroup }) => (
  <p className="text-sm wrap-break-word text-ink-muted">
    {group.members
      .map(surnameFirst)
      .sort((a, b) => a.localeCompare(b, "es"))
      .join(" · ")}
  </p>
);

function FindTeam({
  teams,
  change,
}: {
  teams: MyGroup[];
  change: ReturnType<typeof useMyTeamChange>;
}) {
  const [label, setLabel] = useState("");
  const create = (event: FormEvent) => {
    event.preventDefault();
    change.mutate({
      method: "POST",
      path: "team",
      body: { label: label.trim() },
    });
  };
  return (
    <>
      {teams.length > 0 && (
        <ul className="divide-y divide-line rounded-xl border border-line">
          {teams.map((one) => (
            <li key={one.id} className="flex items-center gap-4 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium wrap-break-word">
                  {one.label}
                </p>
                <Members group={one} />
              </div>
              {one.accepted_at ? (
                <ConfirmButton
                  tone="primary"
                  label="Unirme"
                  question={`¿Unirte a ${one.label}?`}
                  note="Ya aceptó la actividad. Solo tu docente puede sacarte."
                  run={() =>
                    change.mutateAsync({
                      method: "PUT",
                      path: `team/${one.id}`,
                    })
                  }
                />
              ) : (
                <button
                  type="button"
                  aria-label={`Unirme a ${one.label}`}
                  disabled={change.isPending}
                  onClick={() =>
                    change.mutate({ method: "PUT", path: `team/${one.id}` })
                  }
                  className={SECONDARY}
                >
                  Unirme
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={create}>
        <TeamName value={label} onChange={setLabel}>
          <button type="submit" disabled={change.isPending} className={PRIMARY}>
            Crear equipo
          </button>
        </TeamName>
      </form>
    </>
  );
}
