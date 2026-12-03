import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";
import {
  THEMED_PREFIXES,
  THEME_DEFAULTS,
  THEME_INIT_SCRIPT,
  THEME_STORAGE_KEYS,
  applyTheme,
  isThemeMode,
  readStoredTheme,
  resolveThemeScope,
} from "./theme";

function resetHtml() {
  const el = document.documentElement;
  el.className = "";
  el.style.colorScheme = "";
  el.removeAttribute("data-theme-scope");
}

beforeEach(() => {
  localStorage.clear();
  resetHtml();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("resolveThemeScope", () => {
  it("maps the internal portal to the portal scope", () => {
    expect(resolveThemeScope("/internal")).toBe("portal");
    expect(resolveThemeScope("/internal/dashboard")).toBe("portal");
    expect(resolveThemeScope("/internal/config/security")).toBe("portal");
  });

  it("maps a business page and the booking flow to the book scope", () => {
    expect(resolveThemeScope("/book")).toBe("book");
    expect(resolveThemeScope("/book/barber-milan-bitola")).toBe("book");
    expect(resolveThemeScope("/book/barber-milan-bitola/slots")).toBe("book");
    expect(resolveThemeScope("/book/barber-milan-bitola/slots/abc-123")).toBe("book");
    expect(resolveThemeScope("/book/barber-milan-bitola/confirm")).toBe("book");
  });

  it("maps the homepage and marketing pages to the site scope", () => {
    for (const path of ["/", "/about", "/contact", "/privacy", "/terms", "/cookies"]) {
      expect(resolveThemeScope(path)).toBe("site");
    }
  });

  it("gives the auth routes no scope (always light)", () => {
    for (const path of ["/login", "/signup", "/register", "/forgot-password"]) {
      expect(resolveThemeScope(path)).toBeNull();
    }
  });

  it("maps the client portal, profile and user routes to the portal scope", () => {
    // Joined with FEAT-28, once their pages were on the tokens. Both portals
    // share one scope so "log in as" does not drop an admin onto a light page
    // mid-session — ADR-0007.
    for (const path of ["/client", "/client/dashboard", "/profile", "/user/bookings"]) {
      expect(resolveThemeScope(path)).toBe("portal");
    }
  });

  it("still matches whole segments only", () => {
    expect(resolveThemeScope("/clientele")).toBeNull();
    expect(resolveThemeScope("/profiles")).toBeNull();
    expect(resolveThemeScope("/users")).toBeNull();
  });

  it("matches on whole path segments, not prefixes", () => {
    expect(resolveThemeScope("/internally")).toBeNull();
    expect(resolveThemeScope("/aboutus")).toBeNull();
    expect(resolveThemeScope("/bookkeeping")).toBeNull();
    expect(resolveThemeScope("/about/team")).toBe("site");
  });

  it("returns null without a pathname", () => {
    expect(resolveThemeScope(null)).toBeNull();
    expect(resolveThemeScope(undefined)).toBeNull();
    expect(resolveThemeScope("")).toBeNull();
  });
});

describe("the scope tables", () => {
  it("gives every scope in the prefix table a key and a default", () => {
    for (const [, scope] of THEMED_PREFIXES) {
      expect(THEME_STORAGE_KEYS[scope]).toBeTruthy();
      expect(THEME_DEFAULTS[scope]).toMatch(/^(light|dark)$/);
    }
  });

  it("keeps one storage key per scope", () => {
    const keys = Object.values(THEME_STORAGE_KEYS);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("writes every prefix as a rooted path with no trailing slash", () => {
    for (const [prefix] of THEMED_PREFIXES) {
      expect(prefix.startsWith("/")).toBe(true);
      expect(prefix.endsWith("/")).toBe(false);
    }
  });
});

describe("isThemeMode", () => {
  it("accepts only light and dark", () => {
    expect(isThemeMode("light")).toBe(true);
    expect(isThemeMode("dark")).toBe(true);
    expect(isThemeMode("auto")).toBe(false);
    expect(isThemeMode(null)).toBe(false);
  });
});

describe("readStoredTheme", () => {
  it("defaults the public surfaces to dark and the portal to light", () => {
    expect(readStoredTheme("site")).toBe("dark");
    expect(readStoredTheme("book")).toBe("dark");
    expect(readStoredTheme("portal")).toBe("light");
  });

  it("reads each scope from its own key", () => {
    localStorage.setItem("calendra-theme", "light");
    localStorage.setItem("calendra-book-theme", "light");
    localStorage.setItem("calendra-portal-theme", "dark");
    expect(readStoredTheme("site")).toBe("light");
    expect(readStoredTheme("book")).toBe("light");
    expect(readStoredTheme("portal")).toBe("dark");
  });

  it("keeps the booking flow independent of the homepage", () => {
    localStorage.setItem("calendra-theme", "light");
    expect(readStoredTheme("book")).toBe("dark");
  });

  it("ignores a corrupt stored value", () => {
    localStorage.setItem("calendra-theme", "purple");
    expect(readStoredTheme("site")).toBe("dark");
  });

  it("falls back to the default when storage throws", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("denied"); });
    expect(readStoredTheme("portal")).toBe("light");
  });
});

describe("applyTheme", () => {
  it("puts the dark class, color-scheme and scope on <html>", () => {
    applyTheme("site", "dark");
    const el = document.documentElement;
    expect(el.classList.contains("dark")).toBe(true);
    expect(el.style.colorScheme).toBe("dark");
    expect(el.getAttribute("data-theme-scope")).toBe("site");
  });

  it("removes the dark class for light mode but keeps the scope", () => {
    applyTheme("portal", "dark");
    applyTheme("portal", "light");
    const el = document.documentElement;
    expect(el.classList.contains("dark")).toBe(false);
    expect(el.style.colorScheme).toBe("light");
    expect(el.getAttribute("data-theme-scope")).toBe("portal");
  });

  it("clears everything when there is no scope", () => {
    applyTheme("site", "dark");
    applyTheme(null, "dark");
    const el = document.documentElement;
    expect(el.classList.contains("dark")).toBe(false);
    expect(el.style.colorScheme).toBe("");
    expect(el.hasAttribute("data-theme-scope")).toBe(false);
  });
});

// The inline script duplicates resolveThemeScope/applyTheme in ES5 so it can run
// before the bundle loads. These tests run it for real to catch drift.
describe("THEME_INIT_SCRIPT", () => {
  function runAt(pathname: string) {
    // eslint-disable-next-line no-new-func
    new Function("location", THEME_INIT_SCRIPT)({ pathname });
  }

  it("applies the site default (dark) on the homepage", () => {
    runAt("/");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(document.documentElement.getAttribute("data-theme-scope")).toBe("site");
    expect(document.documentElement.style.colorScheme).toBe("dark");
  });

  it("applies the book default (dark) on a business page", () => {
    runAt("/book/barber-milan-bitola");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(document.documentElement.getAttribute("data-theme-scope")).toBe("book");
    expect(document.documentElement.style.colorScheme).toBe("dark");
  });

  it("applies the portal default (light) in the internal portal", () => {
    runAt("/internal/businesses");
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    expect(document.documentElement.getAttribute("data-theme-scope")).toBe("portal");
    expect(document.documentElement.style.colorScheme).toBe("light");
  });

  it("honours the stored choice for the current scope only", () => {
    localStorage.setItem("calendra-theme", "light");
    localStorage.setItem("calendra-book-theme", "light");
    localStorage.setItem("calendra-portal-theme", "dark");

    runAt("/contact");
    expect(document.documentElement.classList.contains("dark")).toBe(false);

    resetHtml();
    runAt("/book/salon");
    expect(document.documentElement.classList.contains("dark")).toBe(false);

    resetHtml();
    runAt("/internal");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });

  it("leaves unthemed routes untouched", () => {
    // /client and /profile joined the portal scope with FEAT-28 and are no
    // longer unthemed; what is left here is genuinely scopeless.
    for (const path of ["/login", "/signup", "/forgot-password", "/internally", "/aboutus", "/bookkeeping"]) {
      resetHtml();
      runAt(path);
      expect(document.documentElement.classList.contains("dark")).toBe(false);
      expect(document.documentElement.hasAttribute("data-theme-scope")).toBe(false);
    }
  });

  it("agrees with resolveThemeScope for every route family", () => {
    const paths = [
      "/", "/about", "/about/x", "/contact", "/privacy", "/terms", "/cookies",
      "/internal", "/internal/x", "/internal/config/security",
      "/book", "/book/x", "/book/x/slots", "/book/x/slots/y", "/book/x/confirm",
      "/client", "/client/dashboard", "/profile", "/user/bookings",
      "/login", "/signup", "/register", "/internally", "/aboutus", "/bookkeeping",
    ];
    for (const path of paths) {
      resetHtml();
      runAt(path);
      expect(document.documentElement.getAttribute("data-theme-scope")).toBe(resolveThemeScope(path));
    }
  });

  it("covers every prefix in the table", () => {
    for (const [prefix, scope] of THEMED_PREFIXES) {
      resetHtml();
      runAt(prefix);
      expect(document.documentElement.getAttribute("data-theme-scope")).toBe(scope);
    }
  });
});
