import { describe, it, expect, vi, beforeEach } from "vitest";

// ─── Prisma mock (must be declared before any import) ────────────────────────
const mockPrisma = vi.hoisted(() => ({
  adminNotification: {
    create: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
    findFirst: vi.fn(),
    findUnique: vi.fn(),
  },
  notificationRead: {
    upsert: vi.fn(),
    createMany: vi.fn(),
  },
  business: {
    findUnique: vi.fn(),
    findMany: vi.fn(),
  },
  staffMember: {
    count: vi.fn(),
  },
  user: {
    update: vi.fn(),
    findFirst: vi.fn(),
  },
}));

vi.mock("../lib/prisma", () => ({ prisma: mockPrisma }));
// Provide a DbNull sentinel so service code that distinguishes "leave as null"
// from "set to null" via Prisma.DbNull resolves to a real value in tests.
// vi.hoisted so the const is initialised before vi.mock's hoisted factory runs.
const { DB_NULL } = vi.hoisted(() => ({ DB_NULL: Symbol("Prisma.DbNull") }));
vi.mock("@bookit/db", () => ({ Prisma: { DbNull: DB_NULL } }));

// ─── Module under test ────────────────────────────────────────────────────────
import {
  createNotification,
  notifyAdmins,
  notifyBusiness,
  getBellNotifications,
  getUnreadCount,
  markAsRead,
  markAllAsRead,
  checkAndNotifyOnboardingComplete,
  checkOnboardingSLA,
  ensureOnboardingReminder,
} from "./app-notifications.service";

// ─── Fixtures ─────────────────────────────────────────────────────────────────

const BIZ_ID = "biz-uuid-1";
const USER_ID = "user-uuid-1";
const OWNER_ID = "owner-uuid-1";
const NOTIF_ID = "notif-uuid-1";

function makeNotifRow(overrides: Record<string, unknown> = {}) {
  return {
    id: NOTIF_ID,
    source: "SYSTEM",
    category: "REGISTRATION",
    message: "New registration",
    link: "/internal/registrations/biz-1",
    targetAudience: "internal",
    targetType: "all",
    targetBusinessId: null,
    isActive: true,
    createdBy: null,
    expiresAt: null,
    createdAt: new Date("2026-05-24T10:00:00Z"),
    reads: [],
    ...overrides,
  };
}

function makeReadRow(userId = USER_ID) {
  return { readAt: new Date("2026-05-24T11:00:00Z"), userId };
}

beforeEach(() => {
  vi.clearAllMocks();
});

// ═════════════════════════════════════════════════════════════════════════════
// createNotification
// ═════════════════════════════════════════════════════════════════════════════

describe("createNotification", () => {
  it("calls prisma.adminNotification.create with all provided fields", async () => {
    mockPrisma.adminNotification.create.mockResolvedValue({ id: NOTIF_ID });

    await createNotification({
      source: "ADMIN",
      category: "ADMIN_MESSAGE",
      message: "Hello clients",
      link: "/some/path",
      targetAudience: "client",
      targetType: "all",
      targetBusinessId: null,
      createdBy: USER_ID,
      expiresAt: null,
    });

    expect(mockPrisma.adminNotification.create).toHaveBeenCalledOnce();
    expect(mockPrisma.adminNotification.create).toHaveBeenCalledWith({
      data: {
        source: "ADMIN",
        category: "ADMIN_MESSAGE",
        message: "Hello clients",
        messageKey: null,
        messageParams: DB_NULL,
        link: "/some/path",
        targetAudience: "client",
        targetType: "all",
        targetBusinessId: null,
        isActive: true,
        createdBy: USER_ID,
        expiresAt: null,
      },
    });
  });

  it("defaults optional fields to null when omitted", async () => {
    mockPrisma.adminNotification.create.mockResolvedValue({ id: NOTIF_ID });

    await createNotification({
      source: "SYSTEM",
      category: "REGISTRATION",
      message: "msg",
      targetAudience: "internal",
    });

    const { data } = mockPrisma.adminNotification.create.mock.calls[0][0];
    expect(data.link).toBeNull();
    expect(data.targetBusinessId).toBeNull();
    expect(data.createdBy).toBeNull();
    expect(data.expiresAt).toBeNull();
  });

  it("defaults targetType to 'all' when not provided", async () => {
    mockPrisma.adminNotification.create.mockResolvedValue({ id: NOTIF_ID });

    await createNotification({
      source: "SYSTEM",
      category: "REGISTRATION",
      message: "msg",
      targetAudience: "internal",
    });

    const { data } = mockPrisma.adminNotification.create.mock.calls[0][0];
    expect(data.targetType).toBe("all");
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// notifyAdmins
// ═════════════════════════════════════════════════════════════════════════════

describe("notifyAdmins", () => {
  it("creates a SYSTEM notification targeted at internal audience", async () => {
    mockPrisma.adminNotification.create.mockResolvedValue({ id: NOTIF_ID });

    await notifyAdmins({ category: "REGISTRATION", message: "New biz signed up" });

    const { data } = mockPrisma.adminNotification.create.mock.calls[0][0];
    expect(data.source).toBe("SYSTEM");
    expect(data.targetAudience).toBe("internal");
    expect(data.targetType).toBe("all");
  });

  it("passes through message, link, and targetBusinessId", async () => {
    mockPrisma.adminNotification.create.mockResolvedValue({ id: NOTIF_ID });

    await notifyAdmins({
      category: "ONBOARDING_COMPLETE",
      message: "Business X completed onboarding",
      link: "/internal/businesses/biz-1",
      targetBusinessId: BIZ_ID,
    });

    const { data } = mockPrisma.adminNotification.create.mock.calls[0][0];
    expect(data.message).toBe("Business X completed onboarding");
    expect(data.link).toBe("/internal/businesses/biz-1");
    expect(data.targetBusinessId).toBe(BIZ_ID);
  });

  it("sets targetBusinessId to null when not provided", async () => {
    mockPrisma.adminNotification.create.mockResolvedValue({ id: NOTIF_ID });

    await notifyAdmins({ category: "REGISTRATION", message: "msg" });

    const { data } = mockPrisma.adminNotification.create.mock.calls[0][0];
    expect(data.targetBusinessId).toBeNull();
  });

  it("sets createdBy to null (system-generated)", async () => {
    mockPrisma.adminNotification.create.mockResolvedValue({ id: NOTIF_ID });

    await notifyAdmins({ category: "REGISTRATION", message: "msg" });

    const { data } = mockPrisma.adminNotification.create.mock.calls[0][0];
    expect(data.createdBy).toBeNull();
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// notifyBusiness
// ═════════════════════════════════════════════════════════════════════════════

describe("notifyBusiness", () => {
  it("creates a SYSTEM notification targeted at a specific business", async () => {
    mockPrisma.adminNotification.create.mockResolvedValue({ id: NOTIF_ID });

    await notifyBusiness({
      businessId: BIZ_ID,
      category: "ONBOARDING_REMINDER",
      message: "Please complete your onboarding",
    });

    const { data } = mockPrisma.adminNotification.create.mock.calls[0][0];
    expect(data.source).toBe("SYSTEM");
    expect(data.targetAudience).toBe("client");
    expect(data.targetType).toBe("specific");
    expect(data.targetBusinessId).toBe(BIZ_ID);
  });

  it("passes through message and optional link", async () => {
    mockPrisma.adminNotification.create.mockResolvedValue({ id: NOTIF_ID });

    await notifyBusiness({
      businessId: BIZ_ID,
      category: "ONBOARDING_REMINDER",
      message: "Complete setup",
      link: "/client/settings",
    });

    const { data } = mockPrisma.adminNotification.create.mock.calls[0][0];
    expect(data.message).toBe("Complete setup");
    expect(data.link).toBe("/client/settings");
  });

  it("sets link to null when not provided", async () => {
    mockPrisma.adminNotification.create.mockResolvedValue({ id: NOTIF_ID });

    await notifyBusiness({ businessId: BIZ_ID, category: "ONBOARDING_REMINDER", message: "msg" });

    const { data } = mockPrisma.adminNotification.create.mock.calls[0][0];
    expect(data.link).toBeNull();
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// getBellNotifications
// ═════════════════════════════════════════════════════════════════════════════

describe("getBellNotifications — internal user", () => {
  it("queries only notifications targeted at internal audience", async () => {
    mockPrisma.adminNotification.findMany.mockResolvedValue([]);

    await getBellNotifications(USER_ID, "internalAdmin");

    const { where } = mockPrisma.adminNotification.findMany.mock.calls[0][0];
    expect(where.targetAudience).toBe("internal");
    expect(where.isActive).toBe(true);
  });

  it("returns isRead: true when a read row exists for this user", async () => {
    const row = makeNotifRow({ reads: [makeReadRow(USER_ID)] });
    mockPrisma.adminNotification.findMany.mockResolvedValue([row]);

    const result = await getBellNotifications(USER_ID, "internalAdmin");

    expect(result[0].isRead).toBe(true);
    expect(result[0].readAt).toBe(new Date("2026-05-24T11:00:00Z").toISOString());
  });

  it("returns isRead: false when no read row exists for this user", async () => {
    const row = makeNotifRow({ reads: [] });
    mockPrisma.adminNotification.findMany.mockResolvedValue([row]);

    const result = await getBellNotifications(USER_ID, "internalAdmin");

    expect(result[0].isRead).toBe(false);
    expect(result[0].readAt).toBeNull();
  });

  it("maps all expected fields", async () => {
    const row = makeNotifRow();
    mockPrisma.adminNotification.findMany.mockResolvedValue([row]);

    const result = await getBellNotifications(USER_ID, "internalAdmin");
    const n = result[0];

    expect(n.id).toBe(NOTIF_ID);
    expect(n.category).toBe("REGISTRATION");
    expect(n.source).toBe("SYSTEM");
    expect(n.message).toBe("New registration");
    expect(n.link).toBe("/internal/registrations/biz-1");
    expect(n.createdAt).toBe(new Date("2026-05-24T10:00:00Z").toISOString());
  });

  it("treats internalManager as an internal user", async () => {
    mockPrisma.adminNotification.findMany.mockResolvedValue([]);

    await getBellNotifications(USER_ID, "internalManager");

    const { where } = mockPrisma.adminNotification.findMany.mock.calls[0][0];
    expect(where.targetAudience).toBe("internal");
  });
});

describe("getBellNotifications — client user", () => {
  it("queries client-audience notifications using OR for all/specific", async () => {
    mockPrisma.adminNotification.findMany.mockResolvedValue([]);

    await getBellNotifications(USER_ID, "clientAdmin", BIZ_ID);

    const { where } = mockPrisma.adminNotification.findMany.mock.calls[0][0];
    expect(where.targetAudience).toBe("client");
    expect(where.isActive).toBe(true);
    expect(where.OR).toEqual([
      { targetType: "all" },
      { targetType: "specific", targetBusinessId: BIZ_ID },
    ]);
  });

  it("limits to 20 results", async () => {
    mockPrisma.adminNotification.findMany.mockResolvedValue([]);

    await getBellNotifications(USER_ID, "clientAdmin", BIZ_ID);

    const { take } = mockPrisma.adminNotification.findMany.mock.calls[0][0];
    expect(take).toBe(20);
  });

  it("returns results ordered by createdAt descending", async () => {
    mockPrisma.adminNotification.findMany.mockResolvedValue([]);

    await getBellNotifications(USER_ID, "clientAdmin", BIZ_ID);

    const { orderBy } = mockPrisma.adminNotification.findMany.mock.calls[0][0];
    expect(orderBy).toEqual({ createdAt: "desc" });
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// getUnreadCount
// ═════════════════════════════════════════════════════════════════════════════

describe("getUnreadCount", () => {
  it("returns the count from prisma for internal users", async () => {
    mockPrisma.adminNotification.count.mockResolvedValue(5);

    const count = await getUnreadCount(USER_ID, "internalAdmin");

    expect(count).toBe(5);
  });

  it("filters by reads.none for this user (internal)", async () => {
    mockPrisma.adminNotification.count.mockResolvedValue(0);

    await getUnreadCount(USER_ID, "internalAdmin");

    const { where } = mockPrisma.adminNotification.count.mock.calls[0][0];
    expect(where.reads).toEqual({ none: { userId: USER_ID } });
    expect(where.targetAudience).toBe("internal");
  });

  it("filters by reads.none for this user (client)", async () => {
    mockPrisma.adminNotification.count.mockResolvedValue(2);

    await getUnreadCount(USER_ID, "clientAdmin", BIZ_ID);

    const { where } = mockPrisma.adminNotification.count.mock.calls[0][0];
    expect(where.reads).toEqual({ none: { userId: USER_ID } });
    expect(where.targetAudience).toBe("client");
    expect(where.OR).toBeDefined();
  });

  it("returns 0 when no unread notifications exist", async () => {
    mockPrisma.adminNotification.count.mockResolvedValue(0);

    const count = await getUnreadCount(USER_ID, "internalAdmin");

    expect(count).toBe(0);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// markAsRead
// ═════════════════════════════════════════════════════════════════════════════

describe("markAsRead", () => {
  it("calls notificationRead.upsert with the compound key", async () => {
    mockPrisma.notificationRead.upsert.mockResolvedValue({});

    await markAsRead(NOTIF_ID, USER_ID);

    expect(mockPrisma.notificationRead.upsert).toHaveBeenCalledOnce();
    expect(mockPrisma.notificationRead.upsert).toHaveBeenCalledWith({
      where: { notificationId_userId: { notificationId: NOTIF_ID, userId: USER_ID } },
      create: { notificationId: NOTIF_ID, userId: USER_ID },
      update: {},
    });
  });

  it("is idempotent — update block is empty to preserve original readAt", async () => {
    mockPrisma.notificationRead.upsert.mockResolvedValue({});

    await markAsRead(NOTIF_ID, USER_ID);

    const call = mockPrisma.notificationRead.upsert.mock.calls[0][0];
    expect(call.update).toEqual({});
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// markAllAsRead
// ═════════════════════════════════════════════════════════════════════════════

describe("markAllAsRead", () => {
  it("calls createMany with all unread notification IDs", async () => {
    const unread = [
      makeNotifRow({ id: "n-1", reads: [] }),
      makeNotifRow({ id: "n-2", reads: [] }),
    ];
    const alreadyRead = makeNotifRow({ id: "n-3", reads: [makeReadRow(USER_ID)] });

    mockPrisma.adminNotification.findMany.mockResolvedValue([...unread, alreadyRead]);
    mockPrisma.notificationRead.createMany.mockResolvedValue({ count: 2 });

    await markAllAsRead(USER_ID, "internalAdmin");

    expect(mockPrisma.notificationRead.createMany).toHaveBeenCalledOnce();
    expect(mockPrisma.notificationRead.createMany).toHaveBeenCalledWith({
      data: [
        { notificationId: "n-1", userId: USER_ID },
        { notificationId: "n-2", userId: USER_ID },
      ],
      skipDuplicates: true,
    });
  });

  it("skips createMany when all notifications are already read", async () => {
    const allRead = [
      makeNotifRow({ id: "n-1", reads: [makeReadRow(USER_ID)] }),
    ];
    mockPrisma.adminNotification.findMany.mockResolvedValue(allRead);

    await markAllAsRead(USER_ID, "internalAdmin");

    expect(mockPrisma.notificationRead.createMany).not.toHaveBeenCalled();
  });

  it("skips createMany when there are no notifications", async () => {
    mockPrisma.adminNotification.findMany.mockResolvedValue([]);

    await markAllAsRead(USER_ID, "internalAdmin");

    expect(mockPrisma.notificationRead.createMany).not.toHaveBeenCalled();
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// checkAndNotifyOnboardingComplete
// ═════════════════════════════════════════════════════════════════════════════

const COMPLETE_BUSINESS = {
  id: BIZ_ID,
  name: "Salon Marta",
  logoUrl: "https://example.com/logo.png",
  description: "A full description here",
  phone: "+38970123456",
  phone2: null,
  owner: { twoFactorSecret: "SECRET" },
  _count: { businessHours: 5, services: 2, bookings: 1 },
};

describe("checkAndNotifyOnboardingComplete", () => {
  it("returns early when business is not found", async () => {
    mockPrisma.business.findUnique.mockResolvedValue(null);
    mockPrisma.staffMember.count.mockResolvedValue(1);

    await checkAndNotifyOnboardingComplete(BIZ_ID);

    expect(mockPrisma.adminNotification.create).not.toHaveBeenCalled();
  });

  it("does not notify when computeOnboardingCompleted returns false (no 2FA)", async () => {
    const incomplete = {
      ...COMPLETE_BUSINESS,
      owner: { twoFactorSecret: null },
    };
    mockPrisma.business.findUnique.mockResolvedValue(incomplete);
    mockPrisma.staffMember.count.mockResolvedValue(1);

    await checkAndNotifyOnboardingComplete(BIZ_ID);

    expect(mockPrisma.adminNotification.create).not.toHaveBeenCalled();
  });

  it("does not notify when active staff count is zero", async () => {
    mockPrisma.business.findUnique.mockResolvedValue(COMPLETE_BUSINESS);
    mockPrisma.staffMember.count.mockResolvedValue(0);
    mockPrisma.adminNotification.findFirst.mockResolvedValue(null);

    await checkAndNotifyOnboardingComplete(BIZ_ID);

    expect(mockPrisma.adminNotification.create).not.toHaveBeenCalled();
  });

  it("does NOT write onboardingCompletedAt — that field belongs to the drawer flow only", async () => {
    mockPrisma.business.findUnique.mockResolvedValue(COMPLETE_BUSINESS);
    mockPrisma.staffMember.count.mockResolvedValue(1);
    mockPrisma.adminNotification.findFirst.mockResolvedValue(null);
    mockPrisma.adminNotification.create.mockResolvedValue({ id: NOTIF_ID });

    await checkAndNotifyOnboardingComplete(BIZ_ID);

    expect(mockPrisma.user.update).not.toHaveBeenCalled();
  });

  it("notifies admins with ONBOARDING_COMPLETE category when first completed", async () => {
    mockPrisma.business.findUnique.mockResolvedValue(COMPLETE_BUSINESS);
    mockPrisma.staffMember.count.mockResolvedValue(1);
    mockPrisma.adminNotification.findFirst.mockResolvedValue(null);
    mockPrisma.adminNotification.create.mockResolvedValue({ id: NOTIF_ID });

    await checkAndNotifyOnboardingComplete(BIZ_ID);

    const { data } = mockPrisma.adminNotification.create.mock.calls[0][0];
    expect(data.category).toBe("ONBOARDING_COMPLETE");
    expect(data.source).toBe("SYSTEM");
    expect(data.targetAudience).toBe("internal");
    expect(data.message).toContain("Salon Marta");
    expect(data.link).toContain(BIZ_ID);
    expect(data.targetBusinessId).toBe(BIZ_ID);
  });

  it("includes the business name in the admin notification message", async () => {
    mockPrisma.business.findUnique.mockResolvedValue(COMPLETE_BUSINESS);
    mockPrisma.staffMember.count.mockResolvedValue(1);
    mockPrisma.adminNotification.findFirst.mockResolvedValue(null);
    mockPrisma.adminNotification.create.mockResolvedValue({ id: NOTIF_ID });

    await checkAndNotifyOnboardingComplete(BIZ_ID);

    const { data } = mockPrisma.adminNotification.create.mock.calls[0][0];
    expect(data.message).toBe("Salon Marta has completed their onboarding setup.");
  });

  it("fires exactly once even if called multiple times (deduplication via existing ONBOARDING_COMPLETE notification)", async () => {
    // First call — no prior notification exists
    mockPrisma.business.findUnique.mockResolvedValue(COMPLETE_BUSINESS);
    mockPrisma.staffMember.count.mockResolvedValue(1);
    mockPrisma.adminNotification.findFirst.mockResolvedValueOnce(null);
    mockPrisma.adminNotification.create.mockResolvedValue({ id: NOTIF_ID });

    await checkAndNotifyOnboardingComplete(BIZ_ID);

    // Second call — notification already exists
    mockPrisma.business.findUnique.mockResolvedValue(COMPLETE_BUSINESS);
    mockPrisma.adminNotification.findFirst.mockResolvedValueOnce({ id: NOTIF_ID });

    await checkAndNotifyOnboardingComplete(BIZ_ID);

    // notification should only be created once
    expect(mockPrisma.adminNotification.create).toHaveBeenCalledOnce();
  });

  // ── computeOnboardingCompleted gate — each missing step individually ─────────
  // These ensure the background job stays silent when onboarding is genuinely
  // incomplete so the drawer is never prematurely suppressed.

  it("does not notify when there are no bookings (booking step not done)", async () => {
    const noBookings = { ...COMPLETE_BUSINESS, _count: { ...COMPLETE_BUSINESS._count, bookings: 0 } };
    mockPrisma.business.findUnique.mockResolvedValue(noBookings);
    mockPrisma.staffMember.count.mockResolvedValue(1);

    await checkAndNotifyOnboardingComplete(BIZ_ID);

    expect(mockPrisma.adminNotification.create).not.toHaveBeenCalled();
    expect(mockPrisma.user.update).not.toHaveBeenCalled();
  });

  it("does not notify when there are no services (service step not done)", async () => {
    const noServices = { ...COMPLETE_BUSINESS, _count: { ...COMPLETE_BUSINESS._count, services: 0 } };
    mockPrisma.business.findUnique.mockResolvedValue(noServices);
    mockPrisma.staffMember.count.mockResolvedValue(1);

    await checkAndNotifyOnboardingComplete(BIZ_ID);

    expect(mockPrisma.adminNotification.create).not.toHaveBeenCalled();
    expect(mockPrisma.user.update).not.toHaveBeenCalled();
  });

  it("does not notify when there are no business hours (availability step not done)", async () => {
    const noHours = { ...COMPLETE_BUSINESS, _count: { ...COMPLETE_BUSINESS._count, businessHours: 0 } };
    mockPrisma.business.findUnique.mockResolvedValue(noHours);
    mockPrisma.staffMember.count.mockResolvedValue(1);

    await checkAndNotifyOnboardingComplete(BIZ_ID);

    expect(mockPrisma.adminNotification.create).not.toHaveBeenCalled();
    expect(mockPrisma.user.update).not.toHaveBeenCalled();
  });

  it("does not notify when the business has no logo (profile step not done)", async () => {
    const noLogo = { ...COMPLETE_BUSINESS, logoUrl: null };
    mockPrisma.business.findUnique.mockResolvedValue(noLogo);
    mockPrisma.staffMember.count.mockResolvedValue(1);

    await checkAndNotifyOnboardingComplete(BIZ_ID);

    expect(mockPrisma.adminNotification.create).not.toHaveBeenCalled();
    expect(mockPrisma.user.update).not.toHaveBeenCalled();
  });

  it("does not notify when the description is too short (profile step not done)", async () => {
    const shortDesc = { ...COMPLETE_BUSINESS, description: "Hi" }; // < 5 chars
    mockPrisma.business.findUnique.mockResolvedValue(shortDesc);
    mockPrisma.staffMember.count.mockResolvedValue(1);

    await checkAndNotifyOnboardingComplete(BIZ_ID);

    expect(mockPrisma.adminNotification.create).not.toHaveBeenCalled();
    expect(mockPrisma.user.update).not.toHaveBeenCalled();
  });

  it("does not notify when neither phone nor phone2 is set (profile step not done)", async () => {
    const noPhone = { ...COMPLETE_BUSINESS, phone: null, phone2: null };
    mockPrisma.business.findUnique.mockResolvedValue(noPhone);
    mockPrisma.staffMember.count.mockResolvedValue(1);

    await checkAndNotifyOnboardingComplete(BIZ_ID);

    expect(mockPrisma.adminNotification.create).not.toHaveBeenCalled();
    expect(mockPrisma.user.update).not.toHaveBeenCalled();
  });

  it("accepts phone2 as a substitute for phone in the profile check", async () => {
    const phone2Only = { ...COMPLETE_BUSINESS, phone: null, phone2: "+38971999888" };
    mockPrisma.business.findUnique.mockResolvedValue(phone2Only);
    mockPrisma.staffMember.count.mockResolvedValue(1);
    mockPrisma.adminNotification.findFirst.mockResolvedValue(null);
    mockPrisma.adminNotification.create.mockResolvedValue({ id: NOTIF_ID });

    await checkAndNotifyOnboardingComplete(BIZ_ID);

    expect(mockPrisma.adminNotification.create).toHaveBeenCalledOnce();
  });

  // ── Regression scenario: admin notification fires, drawer is unaffected ──────
  // This is the definitive test for the regression described in the fix:
  // A client with all 6 steps complete triggers the background job.
  // The job must fire the ONBOARDING_COMPLETE admin notification but must
  // NEVER touch onboardingCompletedAt — that field belongs exclusively to
  // POST /api/auth/me/onboarding-complete (the drawer's own congrats flow).
  it("(regression) fires admin notification but never touches onboardingCompletedAt — drawer flow is the sole owner of that field", async () => {
    mockPrisma.business.findUnique.mockResolvedValue(COMPLETE_BUSINESS);
    mockPrisma.staffMember.count.mockResolvedValue(1);
    mockPrisma.adminNotification.findFirst.mockResolvedValue(null);
    mockPrisma.adminNotification.create.mockResolvedValue({ id: NOTIF_ID });

    await checkAndNotifyOnboardingComplete(BIZ_ID);

    // Admin is notified
    const { data } = mockPrisma.adminNotification.create.mock.calls[0][0];
    expect(data.category).toBe("ONBOARDING_COMPLETE");
    expect(data.targetBusinessId).toBe(BIZ_ID);

    // But the client's onboardingCompletedAt is NOT touched — the drawer must
    // still be able to show the congrats animation on next login.
    expect(mockPrisma.user.update).not.toHaveBeenCalled();
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// checkOnboardingSLA
// ═════════════════════════════════════════════════════════════════════════════

const SLA_BUSINESS = {
  id: BIZ_ID,
  name: "Salon Marta",
  createdAt: new Date(Date.now() - 50 * 60 * 60 * 1000), // 50h ago
  owner: { phone: "+38970999888" },
};

describe("checkOnboardingSLA", () => {
  it("queries businesses created more than 48h ago with no completed onboarding", async () => {
    mockPrisma.business.findMany.mockResolvedValue([]);

    await checkOnboardingSLA();

    const { where } = mockPrisma.business.findMany.mock.calls[0][0];
    expect(where.owner).toEqual({ onboardingCompletedAt: null });
    // createdAt.lt should be within a second of 48h ago
    const cutoff = Date.now() - 48 * 60 * 60 * 1000;
    expect(where.createdAt.lt.getTime()).toBeCloseTo(cutoff, -3);
  });

  it("creates an ONBOARDING_SLA_BREACH notification for each breached business", async () => {
    mockPrisma.business.findMany.mockResolvedValue([SLA_BUSINESS]);
    mockPrisma.adminNotification.findFirst.mockResolvedValue(null); // no existing notification
    mockPrisma.adminNotification.create.mockResolvedValue({ id: NOTIF_ID });

    await checkOnboardingSLA();

    expect(mockPrisma.adminNotification.create).toHaveBeenCalledOnce();
    const { data } = mockPrisma.adminNotification.create.mock.calls[0][0];
    expect(data.category).toBe("ONBOARDING_SLA_BREACH");
    expect(data.source).toBe("SYSTEM");
    expect(data.targetAudience).toBe("internal");
    expect(data.targetBusinessId).toBe(BIZ_ID);
  });

  it("includes business name in the SLA breach message", async () => {
    mockPrisma.business.findMany.mockResolvedValue([SLA_BUSINESS]);
    mockPrisma.adminNotification.findFirst.mockResolvedValue(null);
    mockPrisma.adminNotification.create.mockResolvedValue({ id: NOTIF_ID });

    await checkOnboardingSLA();

    const { data } = mockPrisma.adminNotification.create.mock.calls[0][0];
    expect(data.message).toContain("Salon Marta");
  });

  it("includes the business phone number in the SLA breach message", async () => {
    mockPrisma.business.findMany.mockResolvedValue([SLA_BUSINESS]);
    mockPrisma.adminNotification.findFirst.mockResolvedValue(null);
    mockPrisma.adminNotification.create.mockResolvedValue({ id: NOTIF_ID });

    await checkOnboardingSLA();

    const { data } = mockPrisma.adminNotification.create.mock.calls[0][0];
    expect(data.message).toContain("+38970999888");
  });

  it("shows 'N/A' in the message when the business has no phone", async () => {
    const noPhone = { ...SLA_BUSINESS, owner: { phone: null } };
    mockPrisma.business.findMany.mockResolvedValue([noPhone]);
    mockPrisma.adminNotification.findFirst.mockResolvedValue(null);
    mockPrisma.adminNotification.create.mockResolvedValue({ id: NOTIF_ID });

    await checkOnboardingSLA();

    const { data } = mockPrisma.adminNotification.create.mock.calls[0][0];
    expect(data.message).toContain("N/A");
  });

  it("includes a deep link to the business page", async () => {
    mockPrisma.business.findMany.mockResolvedValue([SLA_BUSINESS]);
    mockPrisma.adminNotification.findFirst.mockResolvedValue(null);
    mockPrisma.adminNotification.create.mockResolvedValue({ id: NOTIF_ID });

    await checkOnboardingSLA();

    const { data } = mockPrisma.adminNotification.create.mock.calls[0][0];
    expect(data.link).toBe(`/internal/registrations/${BIZ_ID}`);
  });

  it("skips a business when an SLA breach notification already exists for it", async () => {
    mockPrisma.business.findMany.mockResolvedValue([SLA_BUSINESS]);
    mockPrisma.adminNotification.findFirst.mockResolvedValue({ id: "existing-notif" });

    await checkOnboardingSLA();

    expect(mockPrisma.adminNotification.create).not.toHaveBeenCalled();
  });

  it("does not create a notification when no businesses have breached SLA", async () => {
    mockPrisma.business.findMany.mockResolvedValue([]);

    await checkOnboardingSLA();

    expect(mockPrisma.adminNotification.create).not.toHaveBeenCalled();
  });

  it("processes multiple businesses independently", async () => {
    const biz2 = { ...SLA_BUSINESS, id: "biz-uuid-2", name: "Barber Joe", owner: { phone: "+38970111222" } };
    mockPrisma.business.findMany.mockResolvedValue([SLA_BUSINESS, biz2]);
    mockPrisma.adminNotification.findFirst.mockResolvedValue(null); // neither has a notification
    mockPrisma.adminNotification.create.mockResolvedValue({ id: NOTIF_ID });

    await checkOnboardingSLA();

    expect(mockPrisma.adminNotification.create).toHaveBeenCalledTimes(2);
    const firstMsg = mockPrisma.adminNotification.create.mock.calls[0][0].data;
    const secondMsg = mockPrisma.adminNotification.create.mock.calls[1][0].data;
    expect(firstMsg.message).toContain("Salon Marta");
    expect(secondMsg.message).toContain("Barber Joe");
  });

  it("skips the breached business but still notifies the other when one has existing notification", async () => {
    const biz2 = { ...SLA_BUSINESS, id: "biz-uuid-2", name: "Barber Joe", owner: { phone: "+38970111222" } };
    mockPrisma.business.findMany.mockResolvedValue([SLA_BUSINESS, biz2]);
    // First business already has a notification, second does not
    mockPrisma.adminNotification.findFirst
      .mockResolvedValueOnce({ id: "existing" }) // SLA_BUSINESS — skip
      .mockResolvedValueOnce(null);              // biz2 — notify
    mockPrisma.adminNotification.create.mockResolvedValue({ id: NOTIF_ID });

    await checkOnboardingSLA();

    expect(mockPrisma.adminNotification.create).toHaveBeenCalledOnce();
    const { data } = mockPrisma.adminNotification.create.mock.calls[0][0];
    expect(data.message).toContain("Barber Joe");
  });

  it("checks for existing SLA notification using the correct category and businessId", async () => {
    mockPrisma.business.findMany.mockResolvedValue([SLA_BUSINESS]);
    mockPrisma.adminNotification.findFirst.mockResolvedValue(null);
    mockPrisma.adminNotification.create.mockResolvedValue({ id: NOTIF_ID });

    await checkOnboardingSLA();

    expect(mockPrisma.adminNotification.findFirst).toHaveBeenCalledWith({
      where: {
        category: "ONBOARDING_SLA_BREACH",
        targetBusinessId: BIZ_ID,
      },
      select: { id: true },
    });
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// ensureOnboardingReminder — fired from the login endpoint
// ═════════════════════════════════════════════════════════════════════════════

describe("ensureOnboardingReminder", () => {
  const BIZ_NAME = "Salon Marta";

  it("does nothing when the owner has already completed onboarding", async () => {
    mockPrisma.user.findFirst.mockResolvedValue({ onboardingCompletedAt: new Date() });

    await ensureOnboardingReminder(BIZ_ID, BIZ_NAME);

    expect(mockPrisma.adminNotification.findFirst).not.toHaveBeenCalled();
    expect(mockPrisma.adminNotification.create).not.toHaveBeenCalled();
  });

  it("does nothing when the business has no owner row (defensive)", async () => {
    mockPrisma.user.findFirst.mockResolvedValue(null);

    await ensureOnboardingReminder(BIZ_ID, BIZ_NAME);

    expect(mockPrisma.adminNotification.create).not.toHaveBeenCalled();
  });

  it("skips when an ONBOARDING_REMINDER for this business already exists", async () => {
    mockPrisma.user.findFirst.mockResolvedValue({ onboardingCompletedAt: null });
    mockPrisma.adminNotification.findFirst.mockResolvedValue({ id: NOTIF_ID });

    await ensureOnboardingReminder(BIZ_ID, BIZ_NAME);

    expect(mockPrisma.adminNotification.findFirst).toHaveBeenCalledWith({
      where: { category: "ONBOARDING_REMINDER", targetBusinessId: BIZ_ID },
      select: { id: true },
    });
    expect(mockPrisma.adminNotification.create).not.toHaveBeenCalled();
  });

  it("creates a client-facing ONBOARDING_REMINDER when one does not yet exist", async () => {
    mockPrisma.user.findFirst.mockResolvedValue({ onboardingCompletedAt: null });
    mockPrisma.adminNotification.findFirst.mockResolvedValue(null);
    mockPrisma.adminNotification.create.mockResolvedValue({ id: NOTIF_ID });

    await ensureOnboardingReminder(BIZ_ID, BIZ_NAME);

    expect(mockPrisma.adminNotification.create).toHaveBeenCalledOnce();
    const { data } = mockPrisma.adminNotification.create.mock.calls[0][0];
    expect(data.category).toBe("ONBOARDING_REMINDER");
    expect(data.source).toBe("SYSTEM");
    expect(data.targetAudience).toBe("client");
    expect(data.targetType).toBe("specific");
    expect(data.targetBusinessId).toBe(BIZ_ID);
    expect(data.link).toBe("/client/settings");
  });

  it("attaches messageKey notifOnboardingReminder and businessName in params", async () => {
    mockPrisma.user.findFirst.mockResolvedValue({ onboardingCompletedAt: null });
    mockPrisma.adminNotification.findFirst.mockResolvedValue(null);
    mockPrisma.adminNotification.create.mockResolvedValue({ id: NOTIF_ID });

    await ensureOnboardingReminder(BIZ_ID, BIZ_NAME);

    const { data } = mockPrisma.adminNotification.create.mock.calls[0][0];
    expect(data.messageKey).toBe("notifOnboardingReminder");
    expect(data.messageParams).toEqual({ businessName: BIZ_NAME });
  });

  it("idempotent across two consecutive logins — second call short-circuits", async () => {
    // 1st login: no reminder yet
    mockPrisma.user.findFirst.mockResolvedValueOnce({ onboardingCompletedAt: null });
    mockPrisma.adminNotification.findFirst.mockResolvedValueOnce(null);
    mockPrisma.adminNotification.create.mockResolvedValueOnce({ id: NOTIF_ID });
    await ensureOnboardingReminder(BIZ_ID, BIZ_NAME);

    // 2nd login: reminder now exists
    mockPrisma.user.findFirst.mockResolvedValueOnce({ onboardingCompletedAt: null });
    mockPrisma.adminNotification.findFirst.mockResolvedValueOnce({ id: NOTIF_ID });
    await ensureOnboardingReminder(BIZ_ID, BIZ_NAME);

    expect(mockPrisma.adminNotification.create).toHaveBeenCalledOnce();
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// i18n — messageKey / messageParams are persisted on system notifications
// ═════════════════════════════════════════════════════════════════════════════

describe("i18n: system notifications carry translation key + params", () => {
  it("checkAndNotifyOnboardingComplete sets notifOnboardingComplete with businessName param", async () => {
    mockPrisma.business.findUnique.mockResolvedValue(COMPLETE_BUSINESS);
    mockPrisma.staffMember.count.mockResolvedValue(1);
    mockPrisma.adminNotification.findFirst.mockResolvedValue(null);
    mockPrisma.adminNotification.create.mockResolvedValue({ id: NOTIF_ID });

    await checkAndNotifyOnboardingComplete(BIZ_ID);

    const { data } = mockPrisma.adminNotification.create.mock.calls[0][0];
    expect(data.messageKey).toBe("notifOnboardingComplete");
    expect(data.messageParams).toEqual({ businessName: "Salon Marta" });
  });

  it("checkOnboardingSLA sets notifOnboardingSlaBreach with businessName + phone params", async () => {
    mockPrisma.business.findMany.mockResolvedValue([{
      id: BIZ_ID,
      name: "Salon Marta",
      createdAt: new Date(Date.now() - 50 * 60 * 60 * 1000),
      owner: { phone: "+38970999888" },
    }]);
    mockPrisma.adminNotification.findFirst.mockResolvedValue(null);
    mockPrisma.adminNotification.create.mockResolvedValue({ id: NOTIF_ID });

    await checkOnboardingSLA();

    const { data } = mockPrisma.adminNotification.create.mock.calls[0][0];
    expect(data.messageKey).toBe("notifOnboardingSlaBreach");
    expect(data.messageParams).toEqual({ businessName: "Salon Marta", phone: "+38970999888" });
  });

  it("checkOnboardingSLA defaults phone param to 'N/A' when owner has no phone", async () => {
    mockPrisma.business.findMany.mockResolvedValue([{
      id: BIZ_ID,
      name: "Salon Marta",
      createdAt: new Date(Date.now() - 50 * 60 * 60 * 1000),
      owner: { phone: null },
    }]);
    mockPrisma.adminNotification.findFirst.mockResolvedValue(null);
    mockPrisma.adminNotification.create.mockResolvedValue({ id: NOTIF_ID });

    await checkOnboardingSLA();

    const { data } = mockPrisma.adminNotification.create.mock.calls[0][0];
    expect(data.messageParams).toEqual({ businessName: "Salon Marta", phone: "N/A" });
  });

  it("notifyAdmins forwards messageKey + messageParams to createNotification", async () => {
    mockPrisma.adminNotification.create.mockResolvedValue({ id: NOTIF_ID });

    await notifyAdmins({
      category: "REGISTRATION",
      message: "New registration",
      messageKey: "notifRegistration",
      messageParams: { businessName: "Acme", ownerName: "John Doe" },
      targetBusinessId: BIZ_ID,
    });

    const { data } = mockPrisma.adminNotification.create.mock.calls[0][0];
    expect(data.messageKey).toBe("notifRegistration");
    expect(data.messageParams).toEqual({ businessName: "Acme", ownerName: "John Doe" });
  });

  it("notifyBusiness forwards messageKey + messageParams to createNotification", async () => {
    mockPrisma.adminNotification.create.mockResolvedValue({ id: NOTIF_ID });

    await notifyBusiness({
      businessId: BIZ_ID,
      category: "ONBOARDING_REMINDER",
      message: "Welcome",
      messageKey: "notifOnboardingReminder",
      messageParams: { businessName: "Acme" },
    });

    const { data } = mockPrisma.adminNotification.create.mock.calls[0][0];
    expect(data.messageKey).toBe("notifOnboardingReminder");
    expect(data.messageParams).toEqual({ businessName: "Acme" });
  });

  it("createNotification uses Prisma.DbNull when messageParams is omitted", async () => {
    mockPrisma.adminNotification.create.mockResolvedValue({ id: NOTIF_ID });

    await createNotification({
      source: "ADMIN",
      category: "ADMIN_MESSAGE",
      message: "Hi",
      targetAudience: "client",
    });

    const { data } = mockPrisma.adminNotification.create.mock.calls[0][0];
    expect(data.messageParams).toBe(DB_NULL);
  });

  it("createNotification sets messageKey to null when omitted (free-text admin message)", async () => {
    mockPrisma.adminNotification.create.mockResolvedValue({ id: NOTIF_ID });

    await createNotification({
      source: "ADMIN",
      category: "ADMIN_MESSAGE",
      message: "Custom admin text",
      targetAudience: "client",
    });

    const { data } = mockPrisma.adminNotification.create.mock.calls[0][0];
    expect(data.messageKey).toBeNull();
  });
});
