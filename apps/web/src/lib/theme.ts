// Light/dark theme scopes for the "Night Shift" redesign.
//
// Two surfaces carry a theme, each with its own remembered choice:
//   - "site"  — the public homepage + marketing pages (default dark)
//   - "admin" — the internal portal (default light)
// Every other route (client portal, profile, booking flow) has no scope and
// always renders light.

export type ThemeMode = "light" | "dark";
export type ThemeScope = "site" | "admin";

export const THEME_STORAGE_KEYS: Record<ThemeScope, string> = {
  site: "calendra-theme",
  admin: "calendra-admin-theme",
};

export const THEME_DEFAULTS: Record<ThemeScope, ThemeMode> = {
  site: "dark",
  admin: "light",
};

/** Public routes rendered with the themed header/footer. */
export const SITE_THEMED_PATHS = ["/", "/about", "/contact", "/privacy", "/terms", "/cookies"];

export function resolveThemeScope(pathname: string | null | undefined): ThemeScope | null {
  if (!pathname) return null;
  if (pathname === "/internal" || pathname.startsWith("/internal/")) return "admin";
  if (pathname === "/") return "site";
  const isMarketing = SITE_THEMED_PATHS.some(
    (p) => p !== "/" && (pathname === p || pathname.startsWith(`${p}/`)),
  );
  return isMarketing ? "site" : null;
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
// reload never flashes the wrong palette. Must stay in sync with
// resolveThemeScope() / applyTheme() above — it is built from the same tables.
export const THEME_INIT_SCRIPT = `(function(){try{var p=location.pathname,m=${JSON.stringify(
  SITE_THEMED_PATHS.filter((x) => x !== "/"),
)},s=null;if(p==="/internal"||p.indexOf("/internal/")===0)s="admin";else if(p==="/")s="site";else for(var i=0;i<m.length;i++)if(p===m[i]||p.indexOf(m[i]+"/")===0)s="site";if(!s)return;var k=${JSON.stringify(
  THEME_STORAGE_KEYS,
)},d=${JSON.stringify(
  THEME_DEFAULTS,
)},v=null;try{v=localStorage.getItem(k[s])}catch(e){}var t=v==="light"||v==="dark"?v:d[s],h=document.documentElement;h.classList.toggle("dark",t==="dark");h.style.colorScheme=t;h.setAttribute("data-theme-scope",s)}catch(e){}})();`;
