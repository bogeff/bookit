import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";

const mockPathnameRef = { value: "/" };

vi.mock("next/navigation", () => ({
  usePathname: () => mockPathnameRef.value,
}));

vi.mock("@/contexts/LanguageContext", () => ({
  useLanguage: () => ({ lang: "en", setLang: vi.fn(), t: { lightMode: "Light mode", darkMode: "Dark mode" } }),
}));

import { ThemeProvider, useTheme } from "./ThemeContext";
import { ThemeToggle } from "@/components/ThemeToggle";

function Probe() {
  const { scope, mode } = useTheme();
  return <output data-testid="probe">{`${scope}:${mode}`}</output>;
}

function renderAt(pathname: string, ui: React.ReactNode = <ThemeToggle />) {
  mockPathnameRef.value = pathname;
  return render(
    <ThemeProvider>
      <Probe />
      {ui}
    </ThemeProvider>,
  );
}

const html = () => document.documentElement;

beforeEach(() => {
  localStorage.clear();
  html().className = "";
  html().style.colorScheme = "";
  html().removeAttribute("data-theme-scope");
  // jsdom has no matchMedia; default to "motion is fine"
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false })));
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete (document as unknown as { startViewTransition?: unknown }).startViewTransition;
});

describe("ThemeProvider", () => {
  it("defaults the public site to dark", () => {
    renderAt("/");
    expect(screen.getByTestId("probe")).toHaveTextContent("site:dark");
    expect(html().classList.contains("dark")).toBe(true);
  });

  it("defaults the internal portal to light", () => {
    renderAt("/internal/dashboard");
    expect(screen.getByTestId("probe")).toHaveTextContent("portal:light");
    expect(html().classList.contains("dark")).toBe(false);
    expect(html().getAttribute("data-theme-scope")).toBe("portal");
  });

  it("restores the stored choice for the surface", () => {
    localStorage.setItem("calendra-portal-theme", "dark");
    renderAt("/internal/dashboard");
    expect(screen.getByTestId("probe")).toHaveTextContent("portal:dark");
    expect(html().classList.contains("dark")).toBe(true);
  });

  it("forces light and renders no toggle on unthemed routes", () => {
    html().classList.add("dark");
    localStorage.setItem("calendra-theme", "dark");
    // /client joined the portal scope with FEAT-28; /login is still scopeless.
    renderAt("/login");
    expect(screen.getByTestId("probe")).toHaveTextContent("null:light");
    expect(html().classList.contains("dark")).toBe(false);
    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
  });

  it("re-applies when navigation crosses into another scope", () => {
    const view = renderAt("/");
    expect(html().classList.contains("dark")).toBe(true);

    mockPathnameRef.value = "/internal/dashboard";
    view.rerender(<ThemeProvider><Probe /><ThemeToggle /></ThemeProvider>);
    expect(screen.getByTestId("probe")).toHaveTextContent("portal:light");
    expect(html().classList.contains("dark")).toBe(false);

    mockPathnameRef.value = "/book/salon";
    view.rerender(<ThemeProvider><Probe /><ThemeToggle /></ThemeProvider>);
    expect(screen.getByTestId("probe")).toHaveTextContent("book:dark");
    expect(html().classList.contains("dark")).toBe(true);

    // The client portal is in the portal scope now, and shares it with the
    // internal portal, so crossing from /book lands on the portal's own
    // remembered choice rather than on nothing. → ADR-0007, FEAT-28
    mockPathnameRef.value = "/client/dashboard";
    view.rerender(<ThemeProvider><Probe /><ThemeToggle /></ThemeProvider>);
    expect(screen.getByTestId("probe")).toHaveTextContent("portal:light");
    expect(html().getAttribute("data-theme-scope")).toBe("portal");
    expect(html().classList.contains("dark")).toBe(false);
  });

  it("carries one remembered choice across both portals", () => {
    // An admin who picks dark and then uses "log in as" must not be dropped
    // onto a light client portal mid-session. → ADR-0007
    localStorage.setItem("calendra-portal-theme", "dark");
    const view = renderAt("/internal/dashboard");
    expect(html().classList.contains("dark")).toBe(true);

    mockPathnameRef.value = "/client/dashboard";
    view.rerender(<ThemeProvider><Probe /><ThemeToggle /></ThemeProvider>);
    expect(screen.getByTestId("probe")).toHaveTextContent("portal:dark");
    expect(html().classList.contains("dark")).toBe(true);
  });

  it("keeps the booking flow on its own remembered choice", () => {
    localStorage.setItem("calendra-theme", "light");
    renderAt("/book/barber-milan-bitola");
    expect(screen.getByTestId("probe")).toHaveTextContent("book:dark");
    expect(html().getAttribute("data-theme-scope")).toBe("book");
  });

  it("follows a change made in another tab", () => {
    renderAt("/");
    localStorage.setItem("calendra-theme", "light");
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: "calendra-theme", newValue: "light" }));
    });
    expect(screen.getByTestId("probe")).toHaveTextContent("site:light");
    expect(html().classList.contains("dark")).toBe(false);
  });

  it("ignores storage events for the other surface", () => {
    renderAt("/");
    localStorage.setItem("calendra-portal-theme", "dark");
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: "calendra-portal-theme", newValue: "dark" }));
    });
    expect(screen.getByTestId("probe")).toHaveTextContent("site:dark");
  });

  it("useTheme throws outside the provider", () => {
    // React reports the render error to the console and to window — silence both
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const swallow = (e: ErrorEvent) => e.preventDefault();
    window.addEventListener("error", swallow);
    expect(() => render(<Probe />)).toThrow("useTheme must be used within ThemeProvider");
    window.removeEventListener("error", swallow);
    spy.mockRestore();
  });
});

describe("ThemeToggle", () => {
  it("switches the site to light, persists it, and flips back", () => {
    renderAt("/");
    const toggle = screen.getByRole("switch", { name: "Light mode" });
    expect(toggle).toHaveAttribute("aria-checked", "false");

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-checked", "true");
    expect(html().classList.contains("dark")).toBe(false);
    expect(html().style.colorScheme).toBe("light");
    expect(localStorage.getItem("calendra-theme")).toBe("light");

    fireEvent.click(toggle);
    expect(html().classList.contains("dark")).toBe(true);
    expect(localStorage.getItem("calendra-theme")).toBe("dark");
  });

  it("keeps the two surfaces' choices separate", () => {
    renderAt("/internal/dashboard");
    fireEvent.click(screen.getByRole("switch"));
    expect(localStorage.getItem("calendra-portal-theme")).toBe("dark");
    expect(localStorage.getItem("calendra-theme")).toBeNull();
  });

  it("the tooltip names the mode a click switches to", () => {
    renderAt("/");
    const toggle = screen.getByRole("switch");
    expect(toggle).toHaveAttribute("title", "Light mode");
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("title", "Dark mode");
  });

  it("the icon variant is a plain button labelled with its action", () => {
    renderAt("/", <ThemeToggle variant="icon" />);
    const button = screen.getByRole("button", { name: "Light mode" });
    fireEvent.click(button);
    expect(screen.getByRole("button", { name: "Dark mode" })).toBeInTheDocument();
    expect(localStorage.getItem("calendra-theme")).toBe("light");
  });

  it("wraps the switch in a view transition when the browser supports one", () => {
    const startViewTransition = vi.fn((cb: () => void) => cb());
    (document as unknown as { startViewTransition: unknown }).startViewTransition = startViewTransition;
    renderAt("/");
    fireEvent.click(screen.getByRole("switch"));
    expect(startViewTransition).toHaveBeenCalledOnce();
    expect(html().classList.contains("dark")).toBe(false);
  });

  it("skips the view transition for reduced-motion users", () => {
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: true })));
    const startViewTransition = vi.fn((cb: () => void) => cb());
    (document as unknown as { startViewTransition: unknown }).startViewTransition = startViewTransition;
    renderAt("/");
    fireEvent.click(screen.getByRole("switch"));
    expect(startViewTransition).not.toHaveBeenCalled();
    expect(html().classList.contains("dark")).toBe(false);
  });

  it("still switches when localStorage is unavailable", () => {
    renderAt("/");
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("denied"); });
    fireEvent.click(screen.getByRole("switch"));
    expect(html().classList.contains("dark")).toBe(false);
    spy.mockRestore();
  });
});
