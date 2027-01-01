import { useQuery } from "@tanstack/react-query";
import { redirect, type RouteObject } from "react-router";
import { CARD } from "../activities/page.tsx";
import { SECONDARY } from "../activities/ui.ts";
import { adminOfferingsQuery, signedIn, useActivate } from "../api/queries.ts";
import type { AdminOffering } from "../api/types.ts";
import { rotationName } from "../labels.ts";
import { isAdmin, type Handle } from "../shell/nav.ts";
import { Problem } from "../problem.tsx";
import { Toggle } from "../toggle.tsx";

/** Comisiones, for admins: which of the year's offerings are in
 *  campus (F34). One that is not is nowhere in it, for anybody. */
function Comisiones() {
  const { data, error } = useQuery(adminOfferingsQuery);
  if (error) return <Problem error={error} />;
  if (!data) return null;
  const subjects = Map.groupBy(data, (one) => one.subjectId);
  return (
    <section className={CARD}>
      <h1 className="text-xl font-semibold">Comisiones</h1>
      {data.length === 0 && (
        <p className="mt-4 text-sm text-ink-muted">No hay comisiones.</p>
      )}
      {[...subjects].map(([id, offerings]) => (
        <Subject key={id} offerings={offerings} />
      ))}
    </section>
  );
}

function Subject({ offerings }: { offerings: AdminOffering[] }) {
  const all = useActivate();
  const off = offerings.filter((one) => !one.activated);
  return (
    <section className="mt-6">
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-3">
        <h2 className="min-w-0 font-semibold wrap-break-word">
          {offerings[0].subjectName}
        </h2>
        {off.length > 1 && (
          <button
            type="button"
            aria-label={`Activar todas las de ${offerings[0].subjectName}`}
            disabled={all.isPending}
            onClick={() =>
              all.mutate({ ids: off.map((one) => one.offeringId), on: true })
            }
            className={SECONDARY}
          >
            Activar todas
          </button>
        )}
      </div>
      {all.error && <Problem error={all.error} />}
      <ul className="mt-2 divide-y divide-line rounded-xl border border-line text-sm">
        {offerings.map((one) => (
          <Row key={one.offeringId} offering={one} />
        ))}
      </ul>
    </section>
  );
}

function Row({ offering }: { offering: AdminOffering }) {
  const change = useActivate();
  const name = rotationName(offering) || "Sin curso";
  // What was pressed, until the answer is back.
  const on = change.isPending ? change.variables.on : offering.activated;
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
      <span className="font-medium">{name}</span>
      <Toggle
        label={`${offering.subjectName} ${name}`}
        hideLabel
        options={[
          { value: "off", label: "Inactiva" },
          { value: "on", label: "Activa" },
        ]}
        value={on ? "on" : "off"}
        onChange={(value) =>
          change.mutate({ ids: [offering.offeringId], on: value === "on" })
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

export const comisionesRoutes: RouteObject[] = [
  {
    path: "comisiones",
    handle: { area: "comisiones" } satisfies Handle,
    loader: async () => (isAdmin((await signedIn()).me) ? null : redirect("/")),
    element: <Comisiones />,
  },
];
