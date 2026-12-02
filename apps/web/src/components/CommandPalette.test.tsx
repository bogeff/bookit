import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";

// ─── Mocks ────────────────────────────────────────────────────────────────────

const mockPush = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
}));

const mockT: Record<string, string> = {
  dashboard: "Dashboard",
  businesses: "Businesses",
  bookingsNav: "Bookings",
  subscriptions: "Subscriptions",
  payouts: "Payouts",
  configuration: "Configuration",
  emailTemplates: "Email templates",
  subscriptionModels: "Subscription models",
  homepage: "Homepage",
  notifications: "Notifications",
  security: "Security",
  inviteABusiness: "Invite a business",
  reviewPendingLabel: "Review pending",
  activityLog: "Activity log",
  statusPending: "Pending",
  statusApproved: "Approved",
  statusSuspended: "Suspended",
  paletteGoTo: "Go to",
  paletteActions: "Actions",
  paletteNoResults: "No results for this search.",
  paletteSearchPlaceholder: "Search a business or action…",
  close: "Close",
};

vi.mock("@/contexts/LanguageContext", () => ({
  useLanguage: () => ({ lang: "en", setLang: vi.fn(), t: mockT }),
}));

import CommandPalette from "./CommandPalette";

const BUSINESSES = [
  { id: "b1", name: "Salon Ana", city: "Skopje", status: "approved" },
  { id: "b2", name: "Barber Bob", city: "Bitola", status: "pending" },
  { id: "b3", name: "Spa Cvetanka", city: "Ohrid", status: "suspended" },
  { id: "b4", name: "Nails Dora", city: null, status: "approved" },
];

let lastUrl = "";

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  mockPush.mockClear();
  lastUrl = "";
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) => {
      lastUrl = url;
      const search = new URL(url, "http://localhost").searchParams.get("search") ?? "";
      const items = search
        ? BUSINESSES.filter((b) => b.name.toLowerCase().includes(search.toLowerCase()))
        : BUSINESSES;
      return Promise.resolve({ ok: true, json: () => Promise.resolve({ success: true, data: { items } }) });
    }),
  );
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** Renders the palette with a parent that owns the open flag, as layouts do. */
function renderPalette({
  open = true,
  onActivityLog,
  portal,
}: {
  open?: boolean;
  onActivityLog?: () => void;
  portal?: "internal" | "client";
} = {}) {
  const onOpenChange = vi.fn();
  function Host() {
    const [isOpen, setIsOpen] = React.useState(open);
    return (
      <CommandPalette
        open={isOpen}
        onOpenChange={(next) => {
          onOpenChange(next);
          setIsOpen(next);
        }}
        onActivityLog={onActivityLog}
        portal={portal}
      />
    );
  }
  const utils = render(<Host />);
  return { ...utils, onOpenChange };
}

async function flushBusinesses() {
  await act(async () => {
    vi.advanceTimersByTime(300);
  });
}

describe("CommandPalette", () => {
  it("renders nothing while closed", () => {
    renderPalette({ open: false });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("shows the three groups, with the businesses capped at 3 before typing", async () => {
    renderPalette();
    await flushBusinesses();

    expect(screen.getAllByRole("group").map((g) => g.getAttribute("aria-label"))).toEqual([
      "Businesses",
      "Actions",
      "Go to",
    ]);

    expect(screen.getByText("Salon Ana")).toBeInTheDocument();
    expect(screen.getByText("Barber Bob")).toBeInTheDocument();
    expect(screen.getByText("Spa Cvetanka")).toBeInTheDocument();
    expect(screen.queryByText("Nails Dora")).toBeNull();
  });

  it("lists every page plus the five config sections in Go-to", async () => {
    renderPalette();
    await flushBusinesses();

    for (const label of ["Dashboard", "Bookings", "Subscriptions", "Email templates", "Security"]) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
  });

  it("shows a business's city and status as its subtitle", async () => {
    renderPalette();
    await flushBusinesses();
    expect(screen.getByText("Skopje · Approved")).toBeInTheDocument();
    expect(screen.getByText("Bitola · Pending")).toBeInTheDocument();
  });

  it("filters the businesses through the endpoint and the rest locally", async () => {
    renderPalette();
    await flushBusinesses();

    fireEvent.change(screen.getByPlaceholderText(mockT.paletteSearchPlaceholder), {
      target: { value: "bob" },
    });
    await flushBusinesses();

    expect(lastUrl).toContain("search=bob");
    await waitFor(() => expect(screen.getByText("Barber Bob")).toBeInTheDocument());
    expect(screen.queryByText("Salon Ana")).toBeNull();
    // "bob" matches no page or action either
    expect(screen.queryByText("Dashboard")).toBeNull();
  });

  it("filters pages by label", async () => {
    renderPalette();
    await flushBusinesses();

    fireEvent.change(screen.getByPlaceholderText(mockT.paletteSearchPlaceholder), {
      target: { value: "secur" },
    });
    await flushBusinesses();

    expect(screen.getByText("Security")).toBeInTheDocument();
    expect(screen.queryByText("Dashboard")).toBeNull();
  });

  it("says so when nothing matches", async () => {
    renderPalette();
    await flushBusinesses();

    fireEvent.change(screen.getByPlaceholderText(mockT.paletteSearchPlaceholder), {
      target: { value: "zzzzz" },
    });
    await flushBusinesses();

    expect(screen.getByText("No results for this search.")).toBeInTheDocument();
  });

  it("selects the first item, and moves with the arrow keys", async () => {
    renderPalette();
    await flushBusinesses();

    const selected = () => document.querySelector('[aria-selected="true"]')?.textContent;
    expect(selected()).toContain("Salon Ana");

    fireEvent.keyDown(window, { key: "ArrowDown" });
    expect(selected()).toContain("Barber Bob");

    fireEvent.keyDown(window, { key: "ArrowUp" });
    expect(selected()).toContain("Salon Ana");
  });

  it("wraps around at both ends", async () => {
    renderPalette();
    await flushBusinesses();
    const selected = () => document.querySelector('[aria-selected="true"]')?.textContent;

    fireEvent.keyDown(window, { key: "ArrowUp" });
    // Last item in the list is the last config section
    expect(selected()).toContain("Security");
    fireEvent.keyDown(window, { key: "ArrowDown" });
    expect(selected()).toContain("Salon Ana");
  });

  it("hovering moves the selection", async () => {
    renderPalette();
    await flushBusinesses();
    const selected = () => document.querySelector('[aria-selected="true"]')?.textContent;

    fireEvent.mouseEnter(screen.getByText("Payouts").closest("button")!);
    expect(selected()).toContain("Payouts");
  });

  it("Enter runs the selected item and closes", async () => {
    const { onOpenChange } = renderPalette();
    await flushBusinesses();

    fireEvent.keyDown(window, { key: "Enter" });

    expect(mockPush).toHaveBeenCalledWith("/internal/businesses/b1");
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("clicking an item navigates and closes", async () => {
    renderPalette();
    await flushBusinesses();

    fireEvent.click(screen.getByText("Subscriptions").closest("button")!);

    expect(mockPush).toHaveBeenCalledWith("/internal/subscriptions");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("the invite action goes to the invite page", async () => {
    renderPalette();
    await flushBusinesses();

    fireEvent.click(screen.getByText("Invite a business").closest("button")!);
    expect(mockPush).toHaveBeenCalledWith("/internal/businesses/invite");
  });

  it("the review action goes to the pending filter", async () => {
    renderPalette();
    await flushBusinesses();

    fireEvent.click(screen.getByText("Review pending").closest("button")!);
    expect(mockPush).toHaveBeenCalledWith("/internal/businesses?status=pending");
  });

  it("offers the activity log only when the layout passes a handler", async () => {
    const onActivityLog = vi.fn();
    const { unmount } = renderPalette({ onActivityLog });
    await flushBusinesses();

    fireEvent.click(screen.getByText("Activity log").closest("button")!);
    expect(onActivityLog).toHaveBeenCalled();
    unmount();

    renderPalette();
    await flushBusinesses();
    expect(screen.queryByText("Activity log")).toBeNull();
  });

  it("Escape closes it", async () => {
    const { onOpenChange } = renderPalette();
    await flushBusinesses();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("clicking the backdrop closes it", async () => {
    const { onOpenChange } = renderPalette();
    await flushBusinesses();

    fireEvent.click(screen.getByLabelText("Close"));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("Cmd+K opens it and Cmd+K again closes it", async () => {
    const { onOpenChange } = renderPalette({ open: false });

    fireEvent.keyDown(window, { key: "k", metaKey: true });
    expect(onOpenChange).toHaveBeenLastCalledWith(true);
    await flushBusinesses();
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "k", metaKey: true });
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
  });

  it("Ctrl+K opens it too", () => {
    const { onOpenChange } = renderPalette({ open: false });
    fireEvent.keyDown(window, { key: "K", ctrlKey: true });
    expect(onOpenChange).toHaveBeenLastCalledWith(true);
  });

  it("a bare k does nothing", () => {
    const { onOpenChange } = renderPalette({ open: false });
    fireEvent.keyDown(window, { key: "k" });
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("clears the query each time it opens", async () => {
    const { onOpenChange: _unused } = renderPalette({ open: false });
    fireEvent.keyDown(window, { key: "k", metaKey: true });
    await flushBusinesses();

    const input = screen.getByPlaceholderText(mockT.paletteSearchPlaceholder) as HTMLInputElement;
    fireEvent.change(input, { target: { value: "bob" } });
    expect(input.value).toBe("bob");

    fireEvent.keyDown(window, { key: "k", metaKey: true });
    fireEvent.keyDown(window, { key: "k", metaKey: true });
    await flushBusinesses();

    expect((screen.getByPlaceholderText(mockT.paletteSearchPlaceholder) as HTMLInputElement).value).toBe("");
  });

  it("survives the endpoint failing", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("offline"))));
    renderPalette();
    await flushBusinesses();

    // No businesses, but the other two groups still work
    expect(screen.getByText("Dashboard")).toBeInTheDocument();
    expect(screen.getByText("Invite a business")).toBeInTheDocument();
  });

  it("survives a payload that is not a list", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve({ success: false }) })),
    );
    renderPalette();
    await flushBusinesses();

    expect(screen.getByText("Dashboard")).toBeInTheDocument();
  });

  it("reads an unwrapped { items } payload as well", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve({ items: [BUSINESSES[0]] }) })),
    );
    renderPalette();
    await flushBusinesses();

    expect(screen.getByText("Salon Ana")).toBeInTheDocument();
  });

  it("arrow keys do nothing when the list is empty", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("offline"))));
    renderPalette();
    await flushBusinesses();

    const input = screen.getByPlaceholderText(mockT.paletteSearchPlaceholder);
    fireEvent.change(input, { target: { value: "zzzzz" } });
    await flushBusinesses();

    fireEvent.keyDown(window, { key: "ArrowDown" });
    fireEvent.keyDown(window, { key: "Enter" });
    expect(mockPush).not.toHaveBeenCalled();
  });
});

describe("CommandPalette — client portal", () => {
  it("offers the client pages, grouped", () => {
    renderPalette({ portal: "client" });
    // Top-level pages
    expect(screen.getByText("Dashboard")).toBeInTheDocument();
    expect(screen.getByText("Schedule")).toBeInTheDocument();
    // Grouped pages, subtitled with their group
    expect(screen.getByText("Business profile")).toBeInTheDocument();
    expect(screen.getByText("Employees")).toBeInTheDocument();
    expect(screen.getByText("Availability")).toBeInTheDocument();
  });

  it("never calls the internal businesses endpoint", async () => {
    renderPalette({ portal: "client" });
    await waitFor(() => {
      const calls = (fetch as unknown as { mock: { calls: string[][] } }).mock.calls.map((c) => c[0]);
      expect(calls.some((u) => String(u).includes("/api/v1/internal/businesses"))).toBe(false);
    });
  });

  it("shows no Businesses group", () => {
    renderPalette({ portal: "client" });
    expect(screen.queryByText("Businesses")).toBeNull();
  });

  it("withholds the platform-wide actions a client may not take", () => {
    renderPalette({ portal: "client" });
    expect(screen.queryByText("Invite a business")).toBeNull();
    expect(screen.queryByText("Review pending")).toBeNull();
  });

  it("still offers the activity log when the layout provides it", () => {
    renderPalette({ portal: "client", onActivityLog: vi.fn() });
    expect(screen.getByText("Activity log")).toBeInTheDocument();
  });

  it("filters the client pages by query", () => {
    renderPalette({ portal: "client" });
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "employ" } });
    expect(screen.getByText("Employees")).toBeInTheDocument();
    expect(screen.queryByText("Schedule")).toBeNull();
  });

  it("defaults to the internal portal when no portal is given", () => {
    renderPalette();
    expect(screen.getByText("Invite a business")).toBeInTheDocument();
  });
});
