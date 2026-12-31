import { LogOut } from "lucide-react";
import { useEffect } from "react";
import { Link, NavLink, useLocation } from "react-router";
import { useLogout, useMe } from "../api/queries.ts";
import type { Area, Local } from "./nav.ts";
import { useName } from "./profile.tsx";
import { useGlobal } from "./shell.tsx";

const ID = "drawer";
const dialog = () => document.getElementById(ID) as HTMLDialogElement | null;
export const openDrawer = () => dialog()?.showModal();

/**
 * Mobile only: local items first (changing section is the common move), then
 * the global ones, then the profile. A native modal `<dialog>`: focus trap,
 * Escape and the backdrop come with it.
 */
export function Drawer({ local, area }: { local?: Local; area?: Area }) {
  const global = useGlobal();
  const me = useMe().data;
  const { pathname } = useLocation();
  // Any navigation closes it, whichever link did it.
  useEffect(() => dialog()?.close(), [pathname]);

  const item =
    "block rounded-xl px-3 py-2 text-sm hover:bg-lilac-50 aria-[current=page]:bg-lilac-50 aria-[current=page]:font-semibold";
  return (
    <dialog
      id={ID}
      // A click on the dialog itself, not its panel, is the backdrop.
      onClick={(event) =>
        event.target === event.currentTarget && dialog()?.close()
      }
      className="m-0 h-dvh max-h-none w-72 max-w-[85vw] bg-card p-0 text-ink backdrop:bg-ink/30"
    >
      <div className="flex h-full flex-col gap-2 p-3">
        {local && (
          <>
            {local.switcher && (
              <p className="px-3 pt-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">
                {local.switcher.label}
              </p>
            )}
            <nav>
              {local.tabs.map((tab) => (
                <NavLink key={tab.to} to={tab.to} className={item}>
                  {tab.label}
                  {tab.badge}
                </NavLink>
              ))}
            </nav>
            <hr className="border-line" />
          </>
        )}
        <nav>
          {global.map((entry) => (
            <Link
              key={entry.area}
              to={entry.to}
              aria-current={entry.area === area ? "page" : undefined}
              className={item}
            >
              {entry.label}
            </Link>
          ))}
        </nav>
        {me && <Account />}
      </div>
    </dialog>
  );
}

function Account() {
  const { name, initials } = useName();
  const logout = useLogout();
  return (
    <>
      <hr className="mt-auto border-line" />
      <div className="flex items-center gap-3 px-3 py-2">
        <span className="grid size-8 place-items-center rounded-full bg-lilac-100 text-xs font-semibold text-lilac-700">
          {initials}
        </span>
        <span className="truncate text-sm font-medium">{name}</span>
      </div>
      <button
        type="button"
        onClick={() => logout.mutate()}
        disabled={logout.isPending}
        className="flex items-center gap-2 rounded-xl px-3 py-2 text-left text-sm hover:bg-lilac-50"
      >
        <LogOut className="size-4" aria-hidden />
        Cerrar sesión
      </button>
    </>
  );
}
