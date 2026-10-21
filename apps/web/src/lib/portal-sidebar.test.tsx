import React from "react";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { SIDEBAR_STORAGE_KEY, usePortalSidebar } from "./portal-sidebar";

// ─── Controllable matchMedia ──────────────────────────────────────────────────
// jsdom has no layout, so the two queries the hook listens to are driven by a
// viewport width we set in the test and then change with `setWidth`.

type Listener = () => void;

let width = 1280;
const listeners = new Set<Listener>();

function matches(query: string) {
  const max = /max-width:\s*(\d+)px/.exec(query);
  if (max) return width <= Number(max[1]);
  const min = /min-width:\s*(\d+)px/.exec(query);
  if (min) return width >= Number(min[1]);
  return false;
}

function setWidth(next: number) {
  act(() => {
    width = next;
    listeners.forEach((l) => l());
  });
}

beforeEach(() => {
  width = 1280;
  listeners.clear();
  localStorage.clear();
  vi.stubGlobal("matchMedia", (query: string) => ({
    get matches() {
      return matches(query);
    },
    media: query,
    addEventListener: (_: string, l: Listener) => { listeners.add(l); },
    removeEventListener: (_: string, l: Listener) => { listeners.delete(l); },
  }));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

// ─── Harness ──────────────────────────────────────────────────────────────────

let api: ReturnType<typeof usePortalSidebar>;

function Probe() {
  api = usePortalSidebar();
  return (
    <div>
      <span data-testid="collapsed">{String(api.collapsed)}</span>
      <span data-testid="isDrawer">{String(api.isDrawer)}</span>
      <span data-testid="drawerOpen">{String(api.drawerOpen)}</span>
    </div>
  );
}

const collapsed = () => screen.getByTestId("collapsed").textContent;
const isDrawer = () => screen.getByTestId("isDrawer").textContent;
const drawerOpen = () => screen.getByTestId("drawerOpen").textContent;

describe("usePortalSidebar", () => {
  it("starts expanded on a wide viewport with nothing stored", () => {
    render(<Probe />);
    expect(collapsed()).toBe("false");
    expect(isDrawer()).toBe("false");
  });

  it("toggles to the rail above 1100px and remembers the choice", () => {
    render(<Probe />);
    act(() => api.toggleCollapsed());
    expect(collapsed()).toBe("true");
    expect(localStorage.getItem(SIDEBAR_STORAGE_KEY)).toBe("rail");

    act(() => api.toggleCollapsed());
    expect(collapsed()).toBe("false");
    expect(localStorage.getItem(SIDEBAR_STORAGE_KEY)).toBe("full");
  });

  it("restores a stored rail on mount", () => {
    localStorage.setItem(SIDEBAR_STORAGE_KEY, "rail");
    render(<Probe />);
    expect(collapsed()).toBe("true");
  });

  it("ignores a junk stored value", () => {
    localStorage.setItem(SIDEBAR_STORAGE_KEY, "sideways");
    render(<Probe />);
    expect(collapsed()).toBe("false");
  });

  it("forces the rail between 900 and 1099px, whatever is stored", () => {
    render(<Probe />);
    expect(collapsed()).toBe("false");
    setWidth(1000);
    expect(collapsed()).toBe("true");
    expect(isDrawer()).toBe("false");
  });

  it("still lets the user expand inside the 900-1099px band", () => {
    width = 1000;
    render(<Probe />);
    expect(collapsed()).toBe("true");
    act(() => api.toggleCollapsed());
    expect(collapsed()).toBe("false");
  });

  it("does not remember a mid-band expand", () => {
    width = 1000;
    render(<Probe />);
    act(() => api.toggleCollapsed());
    expect(localStorage.getItem(SIDEBAR_STORAGE_KEY)).toBeNull();

    // Leaving and re-entering the band starts as a rail again
    setWidth(1280);
    setWidth(1000);
    expect(collapsed()).toBe("true");
  });

  it("keeps the wide choice when passing through the mid band", () => {
    localStorage.setItem(SIDEBAR_STORAGE_KEY, "rail");
    render(<Probe />);
    setWidth(1000);
    act(() => api.toggleCollapsed());
    expect(collapsed()).toBe("false");
    setWidth(1280);
    expect(collapsed()).toBe("true");
  });

  it("is a drawer below 900px, never a rail", () => {
    localStorage.setItem(SIDEBAR_STORAGE_KEY, "rail");
    render(<Probe />);
    setWidth(800);
    expect(isDrawer()).toBe("true");
    // A drawer shows its labels, so it is never reported as collapsed
    expect(collapsed()).toBe("false");
  });

  it("opens and closes the drawer", () => {
    width = 800;
    render(<Probe />);
    expect(drawerOpen()).toBe("false");
    act(() => api.openDrawer());
    expect(drawerOpen()).toBe("true");
    act(() => api.closeDrawer());
    expect(drawerOpen()).toBe("false");
  });

  it("ignores the collapse toggle while it is a drawer", () => {
    width = 800;
    render(<Probe />);
    act(() => api.toggleCollapsed());
    expect(collapsed()).toBe("false");
    expect(localStorage.getItem(SIDEBAR_STORAGE_KEY)).toBeNull();
  });

  it("closes an open drawer when the viewport grows past 900px", () => {
    width = 800;
    render(<Probe />);
    act(() => api.openDrawer());
    expect(drawerOpen()).toBe("true");
    setWidth(1280);
    expect(drawerOpen()).toBe("false");
    expect(isDrawer()).toBe("false");
  });

  it("survives storage being unavailable", () => {
    const getItem = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("denied");
    });
    const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("denied");
    });
    render(<Probe />);
    expect(collapsed()).toBe("false");
    act(() => api.toggleCollapsed());
    expect(collapsed()).toBe("true");
    getItem.mockRestore();
    setItem.mockRestore();
  });
});
