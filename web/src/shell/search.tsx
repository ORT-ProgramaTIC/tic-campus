import { useQuery } from "@tanstack/react-query";
import {
  ClipboardList,
  ClipboardPen,
  FileText,
  Link2,
  Search as SearchIcon,
  X,
  type LucideIcon,
} from "lucide-react";
import { useRef, useState } from "react";
import { Link } from "react-router";
import { FIELD } from "../activities/ui.ts";
import { findableQuery, useMyOfferings, useOfferings } from "../api/queries.ts";
import type { Findable, OfferingSummary } from "../api/types.ts";
import { isProyecto } from "../areas/materias.tsx";
import { POPOVER } from "../panel.tsx";
import { Problem } from "../problem.tsx";
import { search } from "../search.ts";

const KINDS: Record<
  Findable["kind"],
  { label: string; icon: LucideIcon; tone: string }
> = {
  article: { label: "Artículo", icon: FileText, tone: "bg-lilac-300" },
  activity: { label: "Actividad", icon: ClipboardList, tone: "bg-peach-soft" },
  exam: { label: "Examen", icon: ClipboardPen, tone: "bg-peach-soft" },
  material: { label: "Material", icon: Link2, tone: "bg-sky-soft" },
};

/** Past these, typing another letter is quicker than reading on. */
const MOST = 30;

/** Every subject's articles, activities and material, by title (F57). */
export function Search() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const close = () => dialog.current?.close();
  return (
    <>
      <button
        type="button"
        aria-label="Buscar"
        onClick={() => {
          setOpen(true);
          dialog.current?.showModal();
        }}
        className="grid size-9 place-items-center rounded-xl text-ink-muted hover:text-ink"
      >
        <SearchIcon className="size-5" aria-hidden />
      </button>
      <dialog
        ref={dialog}
        aria-label="Buscar"
        onClose={() => setOpen(false)}
        // Only the backdrop is the dialog itself: the rest is its content.
        onClick={(event) => event.target === dialog.current && close()}
        className={`${POPOVER} mx-auto! mt-16! max-h-[calc(100dvh-6rem)] w-[min(36rem,calc(100vw-2rem))] flex-col overflow-hidden bg-onyx text-sm text-ink backdrop:bg-ink/40 open:flex`}
      >
        <div className="flex shrink-0 items-center justify-between px-4 py-2 text-white">
          <h2 className="text-base font-semibold">Buscar</h2>
          <button
            type="button"
            aria-label="Cerrar"
            onClick={close}
            className="grid size-8 place-items-center rounded-lg hover:bg-white/15"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>
        {open && <Finder close={close} />}
      </dialog>
    </>
  );
}

function Finder({ close }: { close: () => void }) {
  const [typed, setTyped] = useState("");
  const { data, error } = useQuery(findableQuery);
  const mine = useMyOfferings().data ?? [];
  const offerings = useOfferings().data ?? [];
  // One's own course first, to open it there.
  const known = [...mine, ...offerings].filter((one) => !isProyecto(one));
  const found = search(data ?? [], typed).flatMap((one) => {
    const offering = known.find(({ offeringId }) =>
      one.offerings.includes(offeringId),
    );
    return offering ? [{ one, offering }] : [];
  });
  return (
    <div className="flex min-h-0 flex-col bg-card">
      <div className="shrink-0 p-4">
        <input
          type="search"
          autoFocus
          aria-label="Buscar"
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          className={`${FIELD} mt-0!`}
        />
        {error && <Problem error={error} />}
      </div>
      {data && typed.trim() && (
        <div className="min-h-0 overflow-y-auto border-t border-line">
          {found.length === 0 ? (
            <p role="status" className="p-4 text-ink-muted">
              No hay resultados.
            </p>
          ) : (
            <ul className="divide-y divide-line">
              {found.slice(0, MOST).map(({ one, offering }, n) => (
                <li key={n}>
                  <Result one={one} offering={offering} close={close} />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function Result({
  one,
  offering,
  close,
}: {
  one: Findable;
  offering: OfferingSummary;
  close: () => void;
}) {
  const { label, icon: Icon, tone } = KINDS[one.kind];
  const look = "flex gap-3 px-4 py-3 hover:bg-lilac-50";
  const body = (
    <>
      <span
        className={`grid size-8 shrink-0 place-items-center rounded-lg text-onyx ${tone}`}
      >
        <Icon className="size-4.5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-xs text-ink-muted">
          {label} · {offering.subjectName}
        </span>
        <span className="block font-medium wrap-break-word">{one.title}</span>
        {one.subtitle && (
          <span className="line-clamp-2 text-xs text-ink-muted">
            {one.subtitle}
          </span>
        )}
      </span>
    </>
  );
  return one.url ? (
    <a href={one.url} target="_blank" rel="noreferrer" className={look}>
      {body}
    </a>
  ) : (
    <Link
      to={`${offering.path}/home/${one.slug}`}
      onClick={close}
      className={look}
    >
      {body}
    </Link>
  );
}
