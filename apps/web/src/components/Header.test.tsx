import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

// ─── Mocks ────────────────────────────────────────────────────────────────────

const mockPathname = { value: "/internal/dashboard" };
vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname.value,
}));

const mockSetLang = vi.fn();
const mockT: Record<string, string> = {
  dashboard: "Dashboard",
  businesses: "Businesses",
  configuration: "Configuration",
  subscriptionModels: "Subscription models",
  emailTemplates: "Email templates",
  businessDetails: "Business details",
  payouts: "Payouts",
  profile: "Profile",
  logout: "Log out",
  menu: "Menu",
  searchOrJumpTo: "Search or jump to…",
  notifications: "Notifications",
  bellEmpty: "No notifications",
  roleInternalAdmin: "Internal admin",
  roleInternalManager: "Internal manager",
  roleClientAdmin: "Client admin",
  roleClientManager: "Client manager",
  roleUser: "User",
};

const mockToggleTheme = vi.fn();
vi.mock("@/contexts/ThemeContext", () => ({
  useTheme: () => ({ scope: "portal", mode: "light", toggle: mockToggleTheme }),
}));

vi.mock("@/contexts/LanguageContext", () => ({
  useLanguage: () => ({ lang: "en", setLang: mockSetLang, t: mockT }),
}));

vi.mock("@/lib/auth-client", () => ({
  performLogout: vi.fn(),
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children: React.ReactNode } & Record<string, unknown>) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

import Header from "./Header";

const USER = { firstName: "Ana", lastName: "Petrova", role: "internalAdmin", avatar: null };

const NOTIFICATIONS = [
  {
    id: "n1",
    category: "REGISTRATION",
    source: "system",
    message: "A business registered",
    link: "/internal/businesses?status=pending",
    createdAt: new Date().toISOString(),
    isRead: false,
  },
  {
    id: "n2",
    category: "ONBOARDING_SLA_BREACH",
    source: "system",
    message: "Onboarding is overdue",
    link: null,
    createdAt: new Date(Date.now() - 3 * 3600_000).toISOString(),
    isRead: true,
  },
];

/** Replaces the bell endpoints with a fixed payload. */
function stubBell(notifications: unknown[] = [], unreadCount = 0) {
  vi.stubGlobal(
    "fetch",
    vi.fn(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ success: true, data: { unreadCount, notifications } }),
      }),
    ),
  );
}

beforeEach(() => {
  mockPathname.value = "/internal/dashboard";
  mockSetLang.mockClear();
  stubBell();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const header = () => document.querySelector("header")!;

function renderHeader(props: Partial<React.ComponentProps<typeof Header>> = {}) {
  const onMobileMenuClick = vi.fn();
  const onSearchOpen = vi.fn();
  const utils = render(
    <Header
      user={USER}
      collapsed={false}
      portal="internal"
      onMobileMenuClick={onMobileMenuClick}
      onSearchOpen={onSearchOpen}
      {...props}
    />,
  );
  return { ...utils, onMobileMenuClick, onSearchOpen };
}

describe("Header — internal portal (Night Shift)", () => {
  it("is a blurred token bar, not a white one", () => {
    renderHeader();
    const cls = header().className;
    expect(cls).toContain("ns-root");
    expect(cls).toContain("bg-bg/[.82]");
    expect(cls).toContain("backdrop-blur-[14px]");
    expect(cls).not.toContain("bg-white");
  });

  it("offsets itself by the sidebar width at the design's 900px breakpoint", () => {
    const { unmount } = renderHeader();
    expect(header().className).toContain("min-[900px]:left-64");
    unmount();

    renderHeader({ collapsed: true });
    expect(header().className).toContain("min-[900px]:left-[76px]");
  });

  it("shows the Calendra / page breadcrumb", () => {
    renderHeader();
    expect(screen.getByText("Calendra")).toBeInTheDocument();
    expect(screen.getByText("Dashboard")).toBeInTheDocument();
  });

  it("adds a second crumb for a config section", () => {
    mockPathname.value = "/internal/config/subscription-models";
    renderHeader();
    expect(screen.getByText("Configuration")).toBeInTheDocument();
    expect(screen.getByText("Subscription models")).toBeInTheDocument();
  });

  it("adds a second crumb for a business detail page", () => {
    mockPathname.value = "/internal/businesses/abc-123";
    renderHeader();
    expect(screen.getByText("Businesses")).toBeInTheDocument();
    expect(screen.getByText("Business details")).toBeInTheDocument();
  });

  it("shows Calendra alone on a route with no crumb", () => {
    mockPathname.value = "/profile";
    renderHeader();
    expect(screen.getByText("Calendra")).toBeInTheDocument();
    expect(screen.queryByText("Dashboard")).toBeNull();
  });

  it("renders the language pill and switches language", () => {
    renderHeader();
    const mk = screen.getByText("MK");
    const en = screen.getByText("EN");
    expect(screen.getByText("SQ")).toBeInTheDocument();
    expect(en).toHaveAttribute("aria-pressed", "true");
    expect(mk).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(mk);
    expect(mockSetLang).toHaveBeenCalledWith("mk");
  });

  it("does NOT render a theme toggle — the internal PAGES are still gray-*", () => {
    // FEAT-25 moves them; until it does, a toggle here would paint a token
    // background behind white cards. The client portal has its toggle.
    renderHeader();
    expect(screen.queryByRole("switch")).toBeNull();
    expect(screen.queryByLabelText(/mode/i)).toBeNull();
  });

  it("opens the drawer and the palette from the compact controls", () => {
    const { onMobileMenuClick, onSearchOpen } = renderHeader();

    fireEvent.click(screen.getByLabelText("Menu"));
    expect(onMobileMenuClick).toHaveBeenCalled();

    fireEvent.click(screen.getByLabelText("Search or jump to…"));
    expect(onSearchOpen).toHaveBeenCalled();
  });

  it("keeps the notification bell, on tokens", async () => {
    renderHeader();
    fireEvent.click(screen.getByLabelText("Notifications"));
    await waitFor(() => expect(screen.getByText("No notifications")).toBeInTheDocument());
    expect((fetch as unknown as { mock: { calls: string[][] } }).mock.calls[0][0]).toContain(
      "/api/v1/internal/notifications/bell",
    );
  });

  it("moves the user menu to the sidebar — no avatar in the header", () => {
    renderHeader();
    expect(screen.queryByText("Ana Petrova")).toBeNull();
    expect(screen.queryByText("AP")).toBeNull();
  });

  it("renders a notification list on tokens, with an unread marker", async () => {
    stubBell(NOTIFICATIONS, 2);
    renderHeader();
    fireEvent.click(screen.getByLabelText("Notifications"));

    await waitFor(() => expect(screen.getByText("A business registered")).toBeInTheDocument());
    expect(screen.getByText("Onboarding is overdue")).toBeInTheDocument();
    // The linked one is a link, the other is not
    expect(screen.getByText("A business registered").closest("a")).not.toBeNull();
    expect(screen.getByText("Onboarding is overdue").closest("a")).toBeNull();
    // Category chips use the tokens, never gray-*
    const chips = Array.from(document.querySelectorAll("span")).map((s) => s.className);
    expect(chips.some((c) => c.includes("bg-line/[.08]"))).toBe(true);
    expect(chips.some((c) => c.includes("bg-accent/[.13]"))).toBe(true);
    expect(chips.some((c) => c.includes("bg-gray-"))).toBe(false);
  });

  it("shows the unread count, capped at 99+", async () => {
    stubBell([], 5);
    const { unmount } = renderHeader();
    await waitFor(() => expect(screen.getByText("5")).toBeInTheDocument());
    unmount();

    stubBell([], 1200);
    renderHeader();
    await waitFor(() => expect(screen.getByText("99+")).toBeInTheDocument());
  });

  it("marks everything read when the bell is opened, and closes on a second click", async () => {
    stubBell(NOTIFICATIONS, 2);
    renderHeader();
    const bell = screen.getByLabelText("Notifications");

    fireEvent.click(bell);
    await waitFor(() => expect(screen.getByText("A business registered")).toBeInTheDocument());
    const calls = (fetch as unknown as { mock: { calls: string[][] } }).mock.calls.map((c) => c[0]);
    expect(calls.some((u) => u.includes("/read-all"))).toBe(true);

    fireEvent.click(bell);
    expect(screen.queryByText("A business registered")).toBeNull();
  });

  it("closes the bell on an outside click", async () => {
    stubBell(NOTIFICATIONS, 0);
    renderHeader();
    fireEvent.click(screen.getByLabelText("Notifications"));
    await waitFor(() => expect(screen.getByText("A business registered")).toBeInTheDocument());

    fireEvent.mouseDown(document.body);
    expect(screen.queryByText("A business registered")).toBeNull();
  });

  it("renders nothing user-specific before the profile loads", () => {
    renderHeader({ user: null });
    expect(screen.queryByLabelText("Notifications")).toBeNull();
    expect(screen.getByText("Dashboard")).toBeInTheDocument();
  });
});

describe("Header — client portal (Night Shift)", () => {
  beforeEach(() => {
    mockPathname.value = "/client/dashboard";
  });

  function renderClient(props: Partial<React.ComponentProps<typeof Header>> = {}) {
    return render(
      <Header
        user={{ ...USER, role: "clientAdmin" }}
        collapsed={false}
        portal="client"
        onMobileMenuClick={vi.fn()}
        {...props}
      />,
    );
  }

  it("paints the bar from the colour tokens, not gray-*", () => {
    renderClient();
    const cls = header().className;
    expect(cls).toContain("ns-root");
    expect(cls).toContain("bg-bg/[.82]");
    expect(cls).not.toContain("bg-white");
    expect(cls).not.toContain("gray-");
  });

  it("uses the portal's 900px offsets, not Tailwind's lg", () => {
    const { unmount } = renderClient({ collapsed: true });
    expect(header().className).toContain("min-[900px]:left-[76px]");
    expect(header().className).not.toContain("lg:left-16");
    unmount();

    renderClient();
    expect(header().className).toContain("min-[900px]:left-64");
  });

  it("renders the light/dark toggle, which the internal portal does not yet", () => {
    renderClient();
    expect(screen.getByLabelText(/mode/i)).toBeInTheDocument();
  });

  it("shows the breadcrumb and the language pill, as the internal portal does", () => {
    renderClient();
    expect(screen.getByText("Calendra")).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Language" })).toBeInTheDocument();
    expect(screen.getByText("MK")).toBeInTheDocument();
  });

  it("builds the breadcrumb from the client page map", () => {
    mockPathname.value = "/client/business/employees";
    renderClient();
    // Group then page — the client tree is two levels deep.
    expect(screen.getByText("My business")).toBeInTheDocument();
    expect(screen.getByText("Employees")).toBeInTheDocument();
  });

  it("does not leak the internal breadcrumb into the client portal", () => {
    mockPathname.value = "/internal/businesses";
    renderClient();
    expect(screen.queryByText("Businesses")).toBeNull();
  });

  it("keeps the avatar and its profile dropdown", () => {
    renderClient();
    expect(screen.getByText("Ana Petrova")).toBeInTheDocument();
    expect(screen.getByText("AP")).toBeInTheDocument();

    fireEvent.click(screen.getByText("AP"));
    expect(screen.getByText("Log out")).toBeInTheDocument();
    expect(screen.getAllByText("Profile").length).toBeGreaterThan(0);
  });

  it("polls the client notifications endpoint", () => {
    renderClient();
    expect((fetch as unknown as { mock: { calls: string[][] } }).mock.calls[0][0]).toContain(
      "/api/client/notifications/bell",
    );
  });
});
