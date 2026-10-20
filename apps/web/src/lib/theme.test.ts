import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";
import {
  THEME_INIT_SCRIPT,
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
  it("maps the internal portal to the admin scope", () => {
    expect(resolveThemeScope("/internal")).toBe("admin");
    expect(resolveThemeScope("/internal/dashboard")).toBe("admin");
    expect(resolveThemeScope("/internal/config/security")).toBe("admin");
  });

  it("maps the homepage and marketing pages to the site scope", () => {
    for (const path of ["/", "/about", "/contact", "/privacy", "/terms", "/cookies"]) {
      expect(resolveThemeScope(path)).toBe("site");
    }
  });

  it("gives the client portal, profile and booking flow no scope (always light)", () => {
    for (const path of ["/client/dashboard", "/profile", "/user/bookings", "/book/some-salon", "/book/some-salon/confirm"]) {
      expect(resolveThemeScope(path)).toBeNull();
    }
  });

  it("matches on whole path segments, not prefixes", () => {
    expect(resolveThemeScope("/internally")).toBeNull();
    expect(resolveThemeScope("/aboutus")).toBeNull();
    expect(resolveThemeScope("/about/team")).toBe("site");
  });

  it("returns null without a pathname", () => {
    expect(resolveThemeScope(null)).toBeNull();
    expect(resolveThemeScope(undefined)).toBeNull();
    expect(resolveThemeScope("")).toBeNull();
  });
});

describe("isThemeMode", () => {
  it("accepts only 'light' and 'dark'", () => {
    expect(isThemeMode("light")).toBe(true);
    expect(isThemeMode("dark")).toBe(true);
    expect(isThemeMode("auto")).toBe(false);
    expect(isThemeMode(null)).toBe(false);
  });
});

describe("readStoredTheme", () => {
  it("defaults the site to dark and the admin to light", () => {
    expect(readStoredTheme("site")).toBe("dark");
    expect(readStoredTheme("admin")).toBe("light");
  });

  it("reads each scope from its own key", () => {
    localStorage.setItem("calendra-theme", "light");
    localStorage.setItem("calendra-admin-theme", "dark");
    expect(readStoredTheme("site")).toBe("light");
    expect(readStoredTheme("admin")).toBe("dark");
  });

  it("ignores a corrupt stored value", () => {
    localStorage.setItem("calendra-theme", "purple");
    expect(readStoredTheme("site")).toBe("dark");
  });

  it("falls back to the default when storage throws", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("denied"); });
    expect(readStoredTheme("admin")).toBe("light");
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
    applyTheme("admin", "dark");
    applyTheme("admin", "light");
    const el = document.documentElement;
    expect(el.classList.contains("dark")).toBe(false);
    expect(el.style.colorScheme).toBe("light");
    expect(el.getAttribute("data-theme-scope")).toBe("admin");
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

  it("applies the admin default (light) in the internal portal", () => {
    runAt("/internal/businesses");
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    expect(document.documentElement.getAttribute("data-theme-scope")).toBe("admin");
    expect(document.documentElement.style.colorScheme).toBe("light");
  });

  it("honours the stored choice for the current scope only", () => {
    localStorage.setItem("calendra-theme", "light");
    localStorage.setItem("calendra-admin-theme", "dark");
    runAt("/contact");
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    resetHtml();
    runAt("/internal");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });

  it("leaves unthemed routes untouched", () => {
    for (const path of ["/client/dashboard", "/book/salon", "/profile", "/internally", "/aboutus"]) {
      runAt(path);
      expect(document.documentElement.classList.contains("dark")).toBe(false);
      expect(document.documentElement.hasAttribute("data-theme-scope")).toBe(false);
    }
  });

  it("agrees with resolveThemeScope for every route family", () => {
    const paths = ["/", "/about", "/about/x", "/contact", "/privacy", "/terms", "/cookies", "/internal", "/internal/x", "/client", "/book/x", "/login", "/user/bookings"];
    for (const path of paths) {
      resetHtml();
      runAt(path);
      expect(document.documentElement.getAttribute("data-theme-scope")).toBe(resolveThemeScope(path));
    }
  });
});
