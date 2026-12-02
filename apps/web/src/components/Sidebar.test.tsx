import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";

// ─── Mocks ────────────────────────────────────────────────────────────────────

const mockPush = vi.fn();
const mockPathname = { value: "/internal/dashboard" };

vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname.value,
  useRouter: () => ({ push: mockPush }),
}));

const mockT: Record<string, string> = {
  dashboard: "Dashboard",
  businesses: "Businesses",
  listOfBusinesses: "List of businesses",
  bookingsNav: "Bookings",
  subscriptions: "Subscriptions",
  payouts: "Payouts",
  configuration: "Configuration",
  emailTemplates: "Email templates",
  subscriptionModels: "Subscription models",
  homepage: "Homepage",
  notifications: "Notifications",
  security: "Security",
  activityLog: "Activity log",
  collapse: "Collapse",
  expand: "Expand",
  profile: "Profile",
  logout: "Log out",
  searchOrJumpTo: "Search or jump to…",
  close: "Close",
  roleInternalAdmin: "Internal admin",
  roleInternalManager: "Internal manager",
  roleClientAdmin: "Client admin",
  roleClientManager: "Client manager",
  roleUser: "User",
  myBusiness: "My business",
  businessProfile: "Business profile",
  employees: "Employees",
  listOfAppointments: "List of appointments",
  promotionalCampaigns: "Campaigns",
  schedule: "Schedule",
  finance: "Finance",
  billingAndSubscription: "Billing",
  availability: "Availability",
  services: "Services",
  documents: "Documents",
};

vi.mock("@/contexts/LanguageContext", () => ({
  useLanguage: () => ({ lang: "en", setLang: vi.fn(), t: mockT }),
}));

const mockLogout = vi.fn();
vi.mock("@/lib/auth-client", () => ({
  performLogout: () => mockLogout(),
}));

vi.mock("next/image", () => ({
  default: ({ priority: _p, quality: _q, alt, ...props }: Record<string, unknown> & { alt: string }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img alt={alt} {...(props as React.ImgHTMLAttributes<HTMLImageElement>)} />
  ),
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children: React.ReactNode } & Record<string, unknown>) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

import Sidebar from "./Sidebar";

const USER = { firstName: "Ana", lastName: "Petrova", role: "internalAdmin", avatar: null };

/** Two pending businesses, one pending payout. */
function stubFetch() {
  const fetchMock = vi.fn((url: string) => {
    if (url.includes("/dashboard")) {
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ data: { businesses: { pending: 2, approved: 5, suspended: 0 } } }),
      });
    }
    if (url.includes("/payouts")) {
      return Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve({ items: [{ status: "pending" }, { status: "completed" }] }),
      });
    }
    if (url.includes("/api/client/business")) {
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ data: { name: "Studio Afrodita", logoUrl: null } }),
      });
    }
    return Promise.resolve({ ok: true, json: () => Promise.resolve({ data: {} }) });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

beforeEach(() => {
  mockPathname.value = "/internal/dashboard";
  mockPush.mockClear();
  mockLogout.mockClear();
  stubFetch();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function renderSidebar(props: Partial<React.ComponentProps<typeof Sidebar>> = {}) {
  const onToggle = vi.fn();
  const onMobileClose = vi.fn();
  const onActivityLogOpen = vi.fn();
  const onSearchOpen = vi.fn();
  const utils = render(
    <Sidebar
      role="internalAdmin"
      collapsed={false}
      onToggle={onToggle}
      mobileOpen={false}
      onMobileClose={onMobileClose}
      portal="internal"
      user={USER}
      onActivityLogOpen={onActivityLogOpen}
      onSearchOpen={onSearchOpen}
      {...props}
    />,
  );
  return { ...utils, onToggle, onMobileClose, onActivityLogOpen, onSearchOpen };
}

const aside = () => document.querySelector("aside")!;

describe("Sidebar — internal portal (Night Shift)", () => {
  it("paints the shell from the colour tokens, not gray-*", () => {
    renderSidebar();
    const cls = aside().className;
    expect(cls).toContain("ns-root");
    expect(cls).toContain("bg-surface-lo");
    expect(cls).not.toContain("bg-white");
    expect(cls).not.toMatch(/\bborder-gray-/);
  });

  it("is 256px expanded and the 76px rail collapsed, switching at 900px", () => {
    const { unmount } = renderSidebar();
    expect(aside().className).toContain("min-[900px]:w-64");
    unmount();

    renderSidebar({ collapsed: true });
    expect(aside().className).toContain("min-[900px]:w-[76px]");
  });

  it("is a 284px off-canvas drawer below 900px", () => {
    const { unmount } = renderSidebar();
    let cls = aside().className;
    expect(cls).toContain("w-[284px]");
    expect(cls).toContain("-translate-x-full");
    expect(cls).toContain("min-[900px]:translate-x-0");
    unmount();

    renderSidebar({ mobileOpen: true });
    cls = aside().className;
    expect(cls).toContain("translate-x-0");
    expect(cls).not.toContain("-translate-x-full");
  });

  it("marks the active item with the glowing red left bar", () => {
    renderSidebar();
    const active = screen.getByText("Dashboard").closest("a")!;
    expect(active.className).toContain("ns-nav-bar");
    expect(active.className).toContain("text-ink");

    const inactive = screen.getByText("Payouts").closest("a")!;
    expect(inactive.className).not.toContain("ns-nav-bar");
    expect(inactive.className).toContain("text-muted");
  });

  it("follows the active item as the route changes", () => {
    mockPathname.value = "/internal/payouts";
    renderSidebar();
    expect(screen.getByText("Payouts").closest("a")!.className).toContain("ns-nav-bar");
    expect(screen.getByText("Dashboard").closest("a")!.className).not.toContain("ns-nav-bar");
  });

  it("opens the command palette from the search row", () => {
    const { onSearchOpen } = renderSidebar();
    fireEvent.click(screen.getByText("Search or jump to…").closest("button")!);
    expect(onSearchOpen).toHaveBeenCalled();
  });

  it("shows the Cmd+K hint on the search row", () => {
    renderSidebar();
    expect(screen.getByText("⌘K")).toBeInTheDocument();
  });

  it("shows counts as badges when expanded", async () => {
    renderSidebar();
    await waitFor(() => expect(screen.getByText("2")).toBeInTheDocument());
    // one pending payout of the two rows returned
    expect(screen.getByText("1")).toBeInTheDocument();
  });

  it("replaces the badges with dots in rail mode", async () => {
    renderSidebar({ collapsed: true });
    await waitFor(() => expect(screen.getByText("2")).toBeInTheDocument());

    // The number is hidden at rail widths; a dot takes its place
    expect(screen.getByText("2").className).toContain("min-[900px]:hidden");
    expect(document.querySelectorAll("span.bg-warn-dot").length).toBe(1);
    expect(document.querySelectorAll("span.bg-accent").length).toBe(1);
  });

  it("gives every nav item a title tooltip in rail mode only", () => {
    const { unmount } = renderSidebar({ collapsed: true });
    expect(screen.getByText("Dashboard").closest("a")).toHaveAttribute("title", "Dashboard");
    unmount();

    renderSidebar();
    expect(screen.getByText("Dashboard").closest("a")).not.toHaveAttribute("title");
  });

  it("navigates instead of expanding when a group is clicked in rail mode", () => {
    const { onMobileClose } = renderSidebar({ collapsed: true });
    fireEvent.click(screen.getByText("Businesses").closest("button")!);
    expect(mockPush).toHaveBeenCalledWith("/internal/businesses");
    expect(onMobileClose).toHaveBeenCalled();
    expect(screen.queryByText("List of businesses")).toBeNull();
  });

  it("expands a group in place when there is room", () => {
    renderSidebar();
    fireEvent.click(screen.getByText("Configuration").closest("button")!);
    expect(screen.getByText("Email templates")).toBeInTheDocument();
    expect(screen.getByText("Security")).toBeInTheDocument();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("hides the configuration group from an internal manager", () => {
    renderSidebar({ role: "internalManager" });
    expect(screen.queryByText("Configuration")).toBeNull();
    expect(screen.getByText("Businesses")).toBeInTheDocument();
  });

  it("holds the activity log, collapse and user card at the bottom", () => {
    const { onActivityLogOpen, onToggle } = renderSidebar();

    fireEvent.click(screen.getByText("Activity log").closest("button")!);
    expect(onActivityLogOpen).toHaveBeenCalled();

    fireEvent.click(screen.getByText("Collapse").closest("button")!);
    expect(onToggle).toHaveBeenCalled();

    expect(screen.getByText("Ana Petrova")).toBeInTheDocument();
    expect(screen.getByText("Internal admin")).toBeInTheDocument();
  });

  it("labels the collapse row Expand once collapsed", () => {
    renderSidebar({ collapsed: true });
    expect(screen.getByText("Expand")).toBeInTheDocument();
    expect(screen.queryByText("Collapse")).toBeNull();
  });

  it("opens a profile/logout menu from the user card", async () => {
    renderSidebar();
    expect(screen.queryByText("Log out")).toBeNull();

    fireEvent.click(screen.getByText("Ana Petrova").closest("button")!);
    expect(screen.getByText("Profile")).toBeInTheDocument();

    fireEvent.click(screen.getByText("Log out"));
    expect(mockLogout).toHaveBeenCalled();
  });

  it("closes the user menu on Escape", () => {
    renderSidebar();
    fireEvent.click(screen.getByText("Ana Petrova").closest("button")!);
    expect(screen.getByText("Profile")).toBeInTheDocument();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByText("Profile")).toBeNull();
  });

  it("closes the user menu on an outside click", () => {
    renderSidebar();
    fireEvent.click(screen.getByText("Ana Petrova").closest("button")!);
    expect(screen.getByText("Profile")).toBeInTheDocument();

    act(() => {
      fireEvent.mouseDown(document.body);
    });
    expect(screen.queryByText("Profile")).toBeNull();
  });

  it("shows initials when the user has no avatar, and the image when they do", () => {
    const { unmount } = renderSidebar();
    expect(screen.getByText("AP")).toBeInTheDocument();
    unmount();

    renderSidebar({ user: { ...USER, avatar: "https://cdn.example/a.png" } });
    expect(screen.queryByText("AP")).toBeNull();
    expect(document.querySelector('img[src="https://cdn.example/a.png"]')).not.toBeNull();
  });

  it("omits the user card until the profile has loaded", () => {
    renderSidebar({ user: null });
    expect(screen.queryByText("Ana Petrova")).toBeNull();
    expect(screen.getByText("Activity log")).toBeInTheDocument();
  });

  it("does not show the client portal's language flags", () => {
    renderSidebar();
    expect(screen.queryByTitle("English")).toBeNull();
  });

  it("never asks the client API for a logo", () => {
    renderSidebar();
    const calls = (fetch as unknown as { mock: { calls: string[][] } }).mock.calls.map((c) => c[0]);
    expect(calls.some((u) => u.includes("/api/client/"))).toBe(false);
  });
});

describe("Sidebar — client portal (Night Shift)", () => {
  beforeEach(() => {
    mockPathname.value = "/client/dashboard";
  });

  function renderClient(props: Partial<React.ComponentProps<typeof Sidebar>> = {}) {
    return render(
      <Sidebar
        role="clientAdmin"
        collapsed={false}
        onToggle={vi.fn()}
        mobileOpen={false}
        onMobileClose={vi.fn()}
        portal="client"
        onActivityLogOpen={vi.fn()}
        {...props}
      />,
    );
  }

  it("paints the shell from the colour tokens, not gray-*", () => {
    renderClient();
    const cls = aside().className;
    expect(cls).toContain("ns-root");
    expect(cls).toContain("bg-surface-lo");
    expect(cls).not.toContain("bg-white");
    expect(cls).not.toContain("gray-");
  });

  it("uses the 900px rail, not Tailwind's lg", () => {
    const { unmount } = renderClient({ collapsed: true });
    expect(aside().className).toContain("min-[900px]:w-[76px]");
    expect(aside().className).not.toContain("lg:w-16");
    unmount();

    renderClient();
    expect(aside().className).toContain("min-[900px]:w-64");
  });

  it("marks the active item with the glowing red bar", () => {
    renderClient();
    const active = screen.getByText("Dashboard").closest("a")!;
    expect(active.className).toContain("ns-nav-bar");
    expect(active.className).not.toContain("bg-red-50");
  });

  it("offers the search row and the Cmd+K hint, as the internal portal does", () => {
    renderClient({ onSearchOpen: vi.fn() });
    expect(screen.getByText("Search or jump to…")).toBeInTheDocument();
    expect(screen.getByText("⌘K")).toBeInTheDocument();
  });

  it("shows the business account card under the Calendra mark", async () => {
    renderClient();
    expect(await screen.findByText("Studio Afrodita")).toBeInTheDocument();
    // The role sits under the business name.
    expect(screen.getByText("Client admin")).toBeInTheDocument();
  });

  it("falls back to initials when the business has no logo", async () => {
    renderClient();
    expect(await screen.findByText("SA")).toBeInTheDocument();
  });

  it("drops the language flags — they live in the header pill now", () => {
    renderClient();
    expect(screen.queryByTitle("English")).toBeNull();
    expect(screen.queryByTitle("Shqip")).toBeNull();
    // The activity log stays, and like the internal portal it is labelled in
    // the expanded sidebar and titled only once collapsed to the rail.
    expect(screen.getByText("Activity log")).toBeInTheDocument();
  });

  it("shows the client menu, not the internal one", () => {
    renderClient();
    expect(screen.getByText("My business")).toBeInTheDocument();
    expect(screen.getByText("Schedule")).toBeInTheDocument();
    expect(screen.queryByText("Subscriptions")).toBeNull();
  });

  it("never asks the internal API for badge counts", () => {
    renderClient();
    const calls = (fetch as unknown as { mock: { calls: string[][] } }).mock.calls.map((c) => c[0]);
    expect(calls.some((u) => u.includes("/api/v1/internal/"))).toBe(false);
    expect(calls.some((u) => u.includes("/api/client/business"))).toBe(true);
  });
});
