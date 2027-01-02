import { Menu } from "lucide-react";
import { useEffect, useRef } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router";
import { useMe } from "../api/queries.ts";
import { CourseNav } from "../course-nav.tsx";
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
 * Two levels, one shell: the thin global header always, and under it the title
 * and tabs of an area that has them. On mobile the drawer holds the
 * tabs too, and the global items.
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
          <div className="min-w-0 flex-1 truncate font-semibold md:hidden">
            {title}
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
      </header>
      <Drawer local={local} area={area} />
      {local && <Title local={local} />}
      {local && <Tabs tabs={local.tabs} />}
      <main
        className={`mx-auto max-w-6xl px-4 pb-8 sm:px-6 ${local ? "pt-6" : "pt-8"}`}
      >
        <Outlet />
      </main>
    </div>
  );
}

/** What the page is about: it scrolls away, and its tabs stay. */
function Title({ local }: { local: Local }) {
  return (
    <div className="mx-auto flex max-w-6xl items-start justify-between gap-3 px-4 pt-5 pb-1 sm:px-6 md:pt-6">
      <div className="flex min-h-10.5 min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
        <Switcher switcher={local.switcher} />
        {local.courses && <CourseNav courses={local.courses} />}
      </div>
      {local.action}
    </div>
  );
}

function Tabs({ tabs }: { tabs: Local["tabs"] }) {
  const nav = useRef<HTMLElement>(null);
  const { pathname } = useLocation();
  // Where they do not all fit, the open one is in sight.
  useEffect(() => {
    nav.current
      ?.querySelector("[aria-current=page]")
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [pathname]);
  if (tabs.length === 0) return null;
  return (
    <div className="sticky top-12 z-10 bg-canvas">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <nav
          ref={nav}
          aria-label="Secciones"
          className="relative flex gap-5.5 overflow-x-auto border-b border-line [scrollbar-width:none] sm:gap-8"
        >
          {tabs.map((tab) => (
            <NavLink
              key={tab.to}
              to={tab.to}
              className={({ isActive }) =>
                `border-b-2 py-3 text-sm font-medium whitespace-nowrap focus-visible:-outline-offset-2 ${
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
    </div>
  );
}
