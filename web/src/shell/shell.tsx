import { Menu } from "lucide-react";
import { Link, NavLink, Outlet } from "react-router";
import { useMe } from "../api/queries.ts";
import { Bell } from "./bell.tsx";
import { Drawer, openDrawer } from "./drawer.tsx";
import { isAdmin, isStaff, useShell, type Area, type Local } from "./nav.ts";
import { Profile, SignIn } from "./profile.tsx";
import { Search } from "./search.tsx";
import { Switcher } from "./switcher.tsx";

export const GLOBAL: { area: Area; label: string; to: string }[] = [
  { area: "inicio", label: "Inicio", to: "/" },
  { area: "materias", label: "Materias", to: "/materias" },
  { area: "horario", label: "Horario", to: "/horario" },
  { area: "proyecto", label: "Proyecto", to: "/proyecto" },
  { area: "dashboard", label: "Dashboard", to: "/dashboard" },
  { area: "comisiones", label: "Comisiones", to: "/comisiones" },
];

/** The global items this user sees: Dashboard only for staff, Comisiones for
 *  admins, and Inicio only for somebody signed in. */
export function useGlobal() {
  const me = useMe().data?.me;
  return GLOBAL.filter(({ area }) => {
    if (area === "dashboard") return me && isStaff(me);
    if (area === "comisiones") return me && isAdmin(me);
    return area !== "inicio" || me;
  });
}

/**
 * Two levels, one shell: the thin global header always, the local bar only
 * where the area has one. On mobile both fold into one row (☰, the switcher
 * as title, the bell) and the drawer holds the rest.
 */
export function Shell() {
  const { area, local } = useShell();
  const global = useGlobal();
  const me = useMe().data;
  const title = global.find((item) => item.area === area)?.label;

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-10 border-b border-line bg-card/90 backdrop-blur">
        <div className="flex h-12 items-center gap-2 px-4 sm:gap-4 sm:px-6">
          <button
            type="button"
            onClick={openDrawer}
            aria-label="Menú"
            className="grid size-9 place-items-center rounded-xl md:hidden"
          >
            <Menu className="size-5" aria-hidden />
          </button>
          <Link
            to="/"
            aria-label="TIC Campus"
            className="hidden items-center gap-2 text-lg font-extrabold tracking-tight md:flex"
          >
            <img src="/brand/tic-x.svg" alt="" aria-hidden className="size-7" />
            {/* An admin's six items need its room on a small tablet. */}
            <span className="hidden lg:inline">
              <span className="text-tic-pink">TIC</span> Campus
            </span>
          </Link>
          <nav className="ml-4 hidden gap-1 md:flex">
            {global.map((item) => (
              <Link
                key={item.area}
                to={item.to}
                aria-current={item.area === area ? "page" : undefined}
                className="rounded-xl px-3 py-1.5 text-sm font-medium text-ink-muted hover:text-ink aria-[current=page]:bg-lilac-50 aria-[current=page]:text-lilac-700"
              >
                {item.label}
              </Link>
            ))}
          </nav>
          {/* Mobile title: the switcher when there is one, else the area. */}
          <div className="min-w-0 flex-1 truncate font-semibold md:hidden">
            {local?.switcher ? (
              <Switcher switcher={local.switcher} id="switcher-mobile" />
            ) : (
              title
            )}
          </div>
          <div className="ml-auto flex items-center gap-1">
            <Search />
            {me ? (
              <>
                <Bell />
                <div className="hidden md:block">
                  <Profile />
                </div>
              </>
            ) : (
              <SignIn />
            )}
          </div>
        </div>
        {local && <LocalBar local={local} />}
      </header>
      <Drawer local={local} area={area} />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <Outlet />
      </main>
    </div>
  );
}

/** Desktop only: the switcher, then the tabs. */
function LocalBar({ local }: { local: Local }) {
  return (
    <div className="mx-auto hidden min-h-11.5 max-w-6xl items-center gap-6 px-4 md:flex sm:px-6">
      {local.switcher && (
        <Switcher switcher={local.switcher} id="switcher-desktop" />
      )}
      <nav className="relative -mb-px flex gap-6 overflow-x-auto pb-px">
        {local.tabs.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            className={({ isActive }) =>
              `-mb-px border-b-2 px-1 py-3 text-sm font-medium whitespace-nowrap ${
                isActive
                  ? "border-lilac-500 text-ink"
                  : "border-transparent text-ink-muted hover:text-ink"
              }`
            }
          >
            {tab.label}
            {tab.badge}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
