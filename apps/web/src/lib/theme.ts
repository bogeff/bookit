// Light/dark theme scopes for the "Night Shift" redesign.
//
// Each themed surface remembers its own choice:
//   - "site"   — the public homepage and marketing pages          (default dark)
//   - "book"   — a business's public page and the booking flow    (default dark)
//   - "portal" — everything behind login: the internal portal, the
//                client portal, /profile and /user                (default light)
// Every other route (/login, /signup, /register, /forgot-password) has no scope
// and always renders light.
//
// The two portals share ONE scope on purpose. They share Sidebar and Header, and
// an admin who picks dark and then uses "Log in as" would otherwise be dropped
// onto a light client portal mid-session. /profile is reachable from both and
// resolves its sidebar from the user's role at runtime, so a pathname-keyed
// scope could not tell the two apart anyway.
// → [[ADR-0005-Route-Scoped-Theming]], [[ADR-0007-Shared-Portal-Chrome]]

export type ThemeMode = "light" | "dark";
export type ThemeScope = "site" | "book" | "portal";

export const THEME_STORAGE_KEYS: Record<ThemeScope, string> = {
  site: "calendra-theme",
  book: "calendra-book-theme",
  portal: "calendra-portal-theme",
};

export const THEME_DEFAULTS: Record<ThemeScope, ThemeMode> = {
  site: "dark",
  book: "dark",
  portal: "light",
};

/**
 * Route prefixes that carry a scope, matched on **whole path segments**:
 * "/about" matches "/about" and "/about/team", never "/aboutus".
 *
 * This table is the single source of truth. `resolveThemeScope()` and the ES5
 * `THEME_INIT_SCRIPT` below are both built from it, and `theme.test.ts` runs the
 * script for real against every route family and compares the two, so they
 * cannot drift apart silently. Add a themed route here — nowhere else.
 *
 * `/client`, `/profile` and `/user` join the `portal` scope when the client
 * portal moves onto the tokens (Backlog FEAT-28). Mapping them before their
 * pages are restyled would paint a token background behind `gray-*` cards.
 */
export const THEMED_PREFIXES: ReadonlyArray<readonly [string, ThemeScope]> = [
  ["/internal", "portal"],
  // Joined the scope with FEAT-28, once their pages were on the tokens. Both
  // portals share one scope on purpose — ADR-0007.
  ["/client", "portal"],
  ["/profile", "portal"],
  ["/user", "portal"],
  ["/book", "book"],
  ["/about", "site"],
  ["/contact", "site"],
  ["/privacy", "site"],
  ["/terms", "site"],
  ["/cookies", "site"],
];

export function resolveThemeScope(pathname: string | null | undefined): ThemeScope | null {
  if (!pathname) return null;
  if (pathname === "/") return "site";
  for (const [prefix, scope] of THEMED_PREFIXES) {
    if (pathname === prefix || pathname.startsWith(`${prefix}/`)) return scope;
  }
  return null;
}

export function isThemeMode(value: unknown): value is ThemeMode {
  return value === "light" || value === "dark";
}

export function readStoredTheme(scope: ThemeScope): ThemeMode {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEYS[scope]);
    if (isThemeMode(stored)) return stored;
  } catch { /* storage unavailable */ }
  return THEME_DEFAULTS[scope];
}

/** Reflect a scope + mode on <html>. A null scope resets the page to light. */
export function applyTheme(scope: ThemeScope | null, mode: ThemeMode) {
  const el = document.documentElement;
  if (!scope) {
    el.classList.remove("dark");
    el.style.colorScheme = "";
    el.removeAttribute("data-theme-scope");
    return;
  }
  el.classList.toggle("dark", mode === "dark");
  el.style.colorScheme = mode;
  el.setAttribute("data-theme-scope", scope);
}

// Inline script for <head>: applies the stored theme before first paint so a
// reload never flashes the wrong palette. Duplicates resolveThemeScope() and
// applyTheme() in ES5 because it must run before the bundle loads — generated
// from the same tables, and checked against them in theme.test.ts.
export const THEME_INIT_SCRIPT = `(function(){try{var p=location.pathname,m=${JSON.stringify(
  THEMED_PREFIXES,
)},s=null;if(p==="/")s="site";else for(var i=0;i<m.length;i++){if(p===m[i][0]||p.indexOf(m[i][0]+"/")===0){s=m[i][1];break}}if(!s)return;var k=${JSON.stringify(
  THEME_STORAGE_KEYS,
)},d=${JSON.stringify(
  THEME_DEFAULTS,
)},v=null;try{v=localStorage.getItem(k[s])}catch(e){}var t=v==="light"||v==="dark"?v:d[s],h=document.documentElement;h.classList.toggle("dark",t==="dark");h.style.colorScheme=t;h.setAttribute("data-theme-scope",s)}catch(e){}})();`;
