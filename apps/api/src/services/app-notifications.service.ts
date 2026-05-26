import { prisma } from "../lib/prisma";
import { Prisma } from "@bookit/db";
import { computeOnboardingCompleted } from "../lib/compute-onboarding";

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

export type NotificationCategory =
  | "ADMIN_MESSAGE"
  | "REGISTRATION"
  | "ONBOARDING_REMINDER"
  | "ONBOARDING_COMPLETE"
  | "ONBOARDING_SLA_BREACH";

export type NotificationMessageParams = Record<string, string | number | null>;

interface CreateNotificationParams {
  source: "ADMIN" | "SYSTEM";
  category: NotificationCategory;
  message: string;                          // English fallback / admin-typed text
  messageKey?: string;                      // i18n key for SYSTEM notifications
  messageParams?: NotificationMessageParams; // interpolation params
  link?: string;
  targetAudience: "client" | "internal";
  targetType?: "all" | "specific";
  targetBusinessId?: string | null;
  createdBy?: string | null;
  expiresAt?: Date | null;
}

// ─────────────────────────────────────────────────────────────────────────────
// Core
// ─────────────────────────────────────────────────────────────────────────────

export async function createNotification(params: CreateNotificationParams) {
  return prisma.adminNotification.create({
    data: {
      source: params.source,
      category: params.category,
      message: params.message,
      messageKey: params.messageKey ?? null,
      messageParams: params.messageParams
        ? (params.messageParams as Prisma.InputJsonValue)
        : Prisma.DbNull,
      link: params.link ?? null,
      targetAudience: params.targetAudience,
      targetType: params.targetType ?? "all",
      targetBusinessId: params.targetBusinessId ?? null,
      isActive: true,
      createdBy: params.createdBy ?? null,
      expiresAt: params.expiresAt ?? null,
    },
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Convenience helpers
// ─────────────────────────────────────────────────────────────────────────────

export function notifyAdmins(params: {
  category: NotificationCategory;
  message: string;
  messageKey?: string;
  messageParams?: NotificationMessageParams;
  link?: string;
  targetBusinessId?: string;
}) {
  return createNotification({
    source: "SYSTEM",
    category: params.category,
    message: params.message,
    messageKey: params.messageKey,
    messageParams: params.messageParams,
    link: params.link,
    targetAudience: "internal",
    targetType: "all",
    targetBusinessId: params.targetBusinessId ?? null,
  });
}

export function notifyBusiness(params: {
  businessId: string;
  category: NotificationCategory;
  message: string;
  messageKey?: string;
  messageParams?: NotificationMessageParams;
  link?: string;
}) {
  return createNotification({
    source: "SYSTEM",
    category: params.category,
    message: params.message,
    messageKey: params.messageKey,
    messageParams: params.messageParams,
    link: params.link,
    targetAudience: "client",
    targetType: "specific",
    targetBusinessId: params.businessId,
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Bell notifications (fetched by the bell dropdown)
// ─────────────────────────────────────────────────────────────────────────────

export async function getBellNotifications(userId: string, role: string, businessId?: string) {
  const isInternal = role === "internalAdmin" || role === "internalManager";

  let where: Record<string, unknown>;

  if (isInternal) {
    // Internal users see all notifications targeted at "internal"
    where = { targetAudience: "internal", isActive: true };
  } else {
    // Client users see notifications for their business or broadcast to all clients
    where = {
      targetAudience: "client",
      isActive: true,
      OR: [
        { targetType: "all" },
        { targetType: "specific", targetBusinessId: businessId },
      ],
    };
  }

  const notifications = await prisma.adminNotification.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 20,
    include: {
      reads: {
        where: { userId },
        select: { readAt: true },
      },
    },
  });

  return notifications.map((n) => ({
    id: n.id,
    category: n.category,
    source: n.source,
    message: n.message,
    messageKey: n.messageKey,
    messageParams: n.messageParams,
    link: n.link,
    createdAt: n.createdAt.toISOString(),
    isRead: n.reads.length > 0,
    readAt: n.reads[0]?.readAt.toISOString() ?? null,
  }));
}

export async function getUnreadCount(userId: string, role: string, businessId?: string): Promise<number> {
  const isInternal = role === "internalAdmin" || role === "internalManager";

  let where: Record<string, unknown>;

  if (isInternal) {
    where = {
      targetAudience: "internal",
      isActive: true,
      reads: { none: { userId } },
    };
  } else {
    where = {
      targetAudience: "client",
      isActive: true,
      OR: [
        { targetType: "all" },
        { targetType: "specific", targetBusinessId: businessId },
      ],
      reads: { none: { userId } },
    };
  }

  return prisma.adminNotification.count({ where });
}

export async function markAsRead(notificationId: string, userId: string) {
  await prisma.notificationRead.upsert({
    where: { notificationId_userId: { notificationId, userId } },
    create: { notificationId, userId },
    update: {}, // already exists — preserve original readAt
  });
}

export async function markAllAsRead(userId: string, role: string, businessId?: string) {
  const notifications = await getBellNotifications(userId, role, businessId);
  const unread = notifications.filter((n) => !n.isRead);
  if (unread.length === 0) return;

  await prisma.notificationRead.createMany({
    data: unread.map((n) => ({ notificationId: n.id, userId })),
    skipDuplicates: true,
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Onboarding completion check
// ─────────────────────────────────────────────────────────────────────────────

export async function checkAndNotifyOnboardingComplete(businessId: string) {
  const [business, activeStaffCount] = await Promise.all([
    prisma.business.findUnique({
      where: { id: businessId },
      include: {
        owner: { select: { twoFactorSecret: true } },
        _count: { select: { businessHours: true, services: true, bookings: true } },
      },
    }),
    prisma.staffMember.count({ where: { businessId, isActive: true } }),
  ]);

  if (!business) return;

  const twoFactorConfigured = business.owner.twoFactorSecret != null;

  const done = computeOnboardingCompleted({
    twoFactorConfigured,
    logoUrl: business.logoUrl,
    name: business.name,
    description: business.description,
    phone: business.phone,
    phone2: business.phone2,
    activeStaffCount,
    businessHoursCount: business._count.businessHours,
    servicesCount: business._count.services,
    bookingsCount: business._count.bookings,
  });

  if (!done) return;

  // Deduplicate: only fire the admin notification once per business.
  // We intentionally do NOT touch onboardingCompletedAt here — that field is
  // owned exclusively by POST /auth/me/onboarding-complete (triggered by the
  // client-side drawer congrats flow). Writing it from a background job would
  // permanently hide the drawer before the client ever sees it.
  const existing = await prisma.adminNotification.findFirst({
    where: { category: "ONBOARDING_COMPLETE", targetBusinessId: businessId },
    select: { id: true },
  });
  if (existing) return;

  await notifyAdmins({
    category: "ONBOARDING_COMPLETE",
    message: `${business.name} has completed their onboarding setup.`,
    messageKey: "notifOnboardingComplete",
    messageParams: { businessName: business.name },
    link: `/internal/registrations/${businessId}`,
    targetBusinessId: businessId,
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// SLA breach check (run on a schedule)
// ─────────────────────────────────────────────────────────────────────────────

export async function checkOnboardingSLA() {
  const cutoff = new Date(Date.now() - 48 * 60 * 60 * 1000);

  // Businesses registered > 48h ago whose owner hasn't completed onboarding
  const businesses = await prisma.business.findMany({
    where: {
      createdAt: { lt: cutoff },
      owner: { onboardingCompletedAt: null },
    },
    include: {
      owner: { select: { phone: true } },
    },
  });

  for (const business of businesses) {
    // Skip if we already sent a SLA breach notification for this business
    const existing = await prisma.adminNotification.findFirst({
      where: {
        category: "ONBOARDING_SLA_BREACH",
        targetBusinessId: business.id,
      },
      select: { id: true },
    });
    if (existing) continue;

    const phone = business.owner.phone ?? "N/A";
    await notifyAdmins({
      category: "ONBOARDING_SLA_BREACH",
      message: `${business.name} has not completed onboarding within 48 hours. Contact them at ${phone}.`,
      messageKey: "notifOnboardingSlaBreach",
      messageParams: { businessName: business.name, phone },
      link: `/internal/registrations/${business.id}`,
      targetBusinessId: business.id,
    });

    console.log(`[sla] Breach notification created for business ${business.id} (${business.name})`);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// First-login onboarding reminder
// ─────────────────────────────────────────────────────────────────────────────
//
// Fired from the login endpoint. Idempotent: if onboarding is incomplete and
// there is no existing ONBOARDING_REMINDER notification for this business yet,
// create one. Safe to call on every login; will only create a notification
// at most once per business while onboarding is incomplete.
export async function ensureOnboardingReminder(businessId: string, businessName: string) {
  // Already completed? Nothing to do.
  const owner = await prisma.user.findFirst({
    where: { ownedBusinesses: { some: { id: businessId } } },
    select: { onboardingCompletedAt: true },
  });
  if (!owner) return;
  if (owner.onboardingCompletedAt) return;

  // Already reminded? Skip.
  const existing = await prisma.adminNotification.findFirst({
    where: { category: "ONBOARDING_REMINDER", targetBusinessId: businessId },
    select: { id: true },
  });
  if (existing) return;

  await notifyBusiness({
    businessId,
    category: "ONBOARDING_REMINDER",
    message: `Welcome to Calendra! Please complete your onboarding setup to start accepting bookings.`,
    messageKey: "notifOnboardingReminder",
    messageParams: { businessName },
    link: "/client/settings",
  });
}
