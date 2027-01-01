import {
  Bell as BellIcon,
  ClipboardCheck,
  ClipboardList,
  ClipboardPen,
  Megaphone,
  MessageCircleQuestion,
  type LucideIcon,
} from "lucide-react";
import { Link } from "react-router";
import { formatDue } from "../activities/dates.ts";
import { useBell, useOfferings, useSeeBell } from "../api/queries.ts";
import type { Notification } from "../api/types.ts";
import { POPOVER } from "../panel.tsx";
import { Problem } from "../problem.tsx";

const KINDS: Record<
  Notification["kind"],
  { label: string; icon: LucideIcon; tone: string }
> = {
  announcement: { label: "Anuncio", icon: Megaphone, tone: "bg-lilac-300" },
  activity: {
    label: "Nueva actividad",
    icon: ClipboardList,
    tone: "bg-peach-soft",
  },
  exam: { label: "Nuevo examen", icon: ClipboardPen, tone: "bg-peach-soft" },
  marks: {
    label: "Nota publicada",
    icon: ClipboardCheck,
    tone: "bg-mint-soft",
  },
  revision: {
    label: "Revisión respondida",
    icon: MessageCircleQuestion,
    tone: "bg-sky-soft",
  },
};

/** Always in the header, every screen size (`navigation-shell.md`, F30). */
export function Bell() {
  const { data: bell, error } = useBell();
  const see = useSeeBell();
  const offerings = useOfferings().data ?? [];
  const unread = bell?.unread ?? 0;
  return (
    <>
      <button
        type="button"
        popoverTarget="campana"
        aria-label={
          unread ? `Notificaciones, ${unread} sin leer` : "Notificaciones"
        }
        style={{ anchorName: "--campana" }}
        className="relative grid size-9 place-items-center rounded-xl text-ink-muted hover:text-ink"
      >
        <BellIcon className="size-5" aria-hidden />
        {unread > 0 && (
          <span
            aria-hidden
            className="absolute -top-0.5 -right-0.5 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-lilac-700 px-1 text-[0.6875rem] font-semibold text-white tabular-nums"
          >
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
      <div
        id="campana"
        popover="auto"
        onToggle={(event) => {
          if (event.newState === "open" && bell && unread > 0) see.mutate(bell);
        }}
        style={{
          positionAnchor: "--campana",
          top: "anchor(bottom)",
          right: "anchor(right)",
          // Popovers default to `inset: 0`, and that `left: 0` beats `right`.
          left: "auto",
        }}
        className={`${POPOVER} max-h-[min(32rem,calc(100dvh-5rem))] w-[min(24rem,calc(100vw-2rem))] flex-col overflow-hidden bg-onyx text-sm text-ink open:flex`}
      >
        <h2 className="shrink-0 px-4 py-3 text-base font-semibold text-white">
          Notificaciones
        </h2>
        {error ? (
          <div className="bg-card p-4">
            <Problem error={error} />
          </div>
        ) : !bell?.items.length ? (
          <p className="bg-card p-4 text-ink-muted">No tenés notificaciones.</p>
        ) : (
          <ul className="min-h-0 divide-y divide-line overflow-y-auto bg-card">
            {bell.items.map((one) => {
              const { label, icon: Icon, tone } = KINDS[one.kind];
              const offering = offerings.find(
                ({ offeringId }) => offeringId === one.offeringId,
              );
              const page = {
                announcement: "",
                activity: `/home/${one.slug}`,
                exam: `/home/${one.slug}`,
                marks: "/notas",
                revision: "/revisiones",
              }[one.kind];
              return (
                <li key={`${one.kind} ${one.id}`}>
                  <Link
                    // What is not this year's has no page here: Inicio.
                    to={offering ? offering.path + page : "/"}
                    onClick={(event) =>
                      event.currentTarget
                        .closest<HTMLElement>("[popover]")
                        ?.hidePopover()
                    }
                    className={`flex gap-3 px-4 py-3 ${one.read ? "hover:bg-lilac-50" : "bg-lilac-100 hover:bg-lilac-300/60"}`}
                  >
                    <span
                      className={`grid size-8 shrink-0 place-items-center rounded-lg text-onyx ${tone}`}
                    >
                      <Icon className="size-4.5" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs text-ink/75">
                        {label}
                        {offering && ` · ${offering.subjectName}`}
                      </span>
                      <span className="block font-medium wrap-break-word">
                        {one.title}
                      </span>
                      <span className="block text-xs text-ink/75">
                        {formatDue(one.at)}
                      </span>
                    </span>
                    {!one.read && (
                      <span
                        role="img"
                        aria-label="Sin leer"
                        className="mt-1.5 size-2 shrink-0 rounded-full bg-lilac-700"
                      />
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>
  );
}
