import { LogOut } from "lucide-react";
import { login } from "../api/client.ts";
import { useLogout, useMe } from "../api/queries.ts";
import { POPOVER } from "../panel.tsx";

/** The caller's display name and initials, shared by the menu and the drawer. */
export function useName() {
  // Only drawn for somebody signed in.
  const me = useMe().data!.me;
  const name =
    [me.given_name, me.family_name].filter(Boolean).join(" ") ||
    me.name ||
    me.email ||
    "";
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");
  return { name, initials, email: me.email };
}

/** In the profile's place while nobody is signed in. */
export const SignIn = () => (
  <button
    type="button"
    onClick={() => {
      try {
        login();
      } catch {
        // It throws once the page is on its way out.
      }
    }}
    className="rounded-xl bg-lilac-300 px-3 py-1.5 text-sm font-medium text-ink hover:bg-lilac-500 hover:text-white"
  >
    Iniciar sesión
  </button>
);

/** The avatar and its menu (desktop; the drawer has its own copy). */
export function Profile() {
  const { name, initials, email } = useName();
  const logout = useLogout();

  return (
    <>
      <button
        type="button"
        popoverTarget="perfil"
        aria-label="Tu cuenta"
        style={{ anchorName: "--perfil" }}
        className="grid size-8 place-items-center rounded-full bg-lilac-100 text-xs font-semibold text-lilac-700"
      >
        {initials}
      </button>
      <div
        id="perfil"
        popover="auto"
        style={{
          positionAnchor: "--perfil",
          top: "anchor(bottom)",
          right: "anchor(right)",
          // Popovers default to `inset: 0`, and that `left: 0` beats `right`.
          left: "auto",
        }}
        className={`${POPOVER} w-64 bg-card p-2 text-ink`}
      >
        <div className="px-3 py-2">
          <p className="font-medium">{name}</p>
          {email && <p className="text-sm text-ink-muted">{email}</p>}
        </div>
        <button
          type="button"
          onClick={() => logout.mutate()}
          disabled={logout.isPending}
          className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm hover:bg-lilac-50"
        >
          <LogOut className="size-4" aria-hidden />
          Cerrar sesión
        </button>
      </div>
    </>
  );
}
