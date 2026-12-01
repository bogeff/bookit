import { Router, type IRouter, Request, Response } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { asyncHandler } from "../lib/async-handler";
import { authenticate, requireRole } from "../middleware/auth.middleware";
import { logAudit } from "../services/audit.service";
import { normalizePhone, isValidMKPhone, generateBusinessSlug, readServiceSnapshot, mkLocalToUtc, formatMKDateISO as mkDateStr, formatMKTimeHHMM as mkTimeStr } from "@bookit/utils";
import { signAccessToken } from "../lib/jwt";
import type { JwtPayload } from "@bookit/types";
import { computeOnboardingCompleted } from "../lib/compute-onboarding";
import { getBellNotifications, getUnreadCount, markAsRead, markAllAsRead, createNotification } from "../services/app-notifications.service";
import { sendSms } from "../services/notification.service";
import { impersonateUser } from "../services/impersonation.service";
import { listPayouts, createPayout, getDepositSummary } from "../services/payout.service";
import { notFound, badRequest, ok, created, error } from "../lib/respond";
import { slotConflictWhere, customerPhoneStoredSchema } from "../lib/booking-validation";

// Helper to safely extract a single param value
function param(req: Request, name: string): string {
  const val = req.params[name];
  return Array.isArray(val) ? val[0] : val;
}

export const internalRouter: IRouter = Router();

// All internal routes require authentication + internal role
internalRouter.use(authenticate, requireRole("internalAdmin", "internalManager"));

// ═════════════════════════════════════════════════════════════════════════════
// REGISTRATIONS
// ═════════════════════════════════════════════════════════════════════════════

// ── GET /api/v1/internal/registrations ──────────────────────────────────────
// List businesses filtered by status (default: all). Paginated.
internalRouter.get("/registrations", asyncHandler(async (req, res) => {
  const status = req.query.status as string | undefined;
  const page = Math.max(1, parseInt(req.query.page as string) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit as string) || 20));
  const offset = (page - 1) * limit;

  const where = status ? { status: status as "pending" | "approved" | "suspended" } : {};

  const [businesses, total] = await Promise.all([
    prisma.business.findMany({
      where,
      include: {
        owner: {
          select: { id: true, firstName: true, lastName: true, email: true, phone: true },
        },
      },
      orderBy: { createdAt: "desc" },
      skip: offset,
      take: limit,
    }),
    prisma.business.count({ where }),
  ]);

  res.json({
    success: true,
    data: {
      items: businesses,
      total,
      page,
      totalPages: Math.ceil(total / limit),
    },
  });
}));

// ── GET /api/v1/internal/registrations/:id ──────────────────────────────────
internalRouter.get("/registrations/:id", asyncHandler(async (req, res) => {
  const business = await prisma.business.findUnique({
    where: { id: param(req, "id") },
    include: {
      owner: {
        select: { id: true, firstName: true, lastName: true, email: true, phone: true, createdAt: true, twoFactorEnabled: true, twoFactorSecret: true },
      },
      subscription: {
        include: { subscriptionModel: true },
      },
    },
  });

  if (!business) {
    res.status(404).json({
      success: false,
      error: { code: "NOT_FOUND", message: "Business not found" },
    });
    return;
  }

  // Never expose the raw TOTP secret to the browser — only whether 2FA is configured.
  const { twoFactorSecret, ...ownerSafe } = business.owner;
  res.json({
    success: true,
    data: { ...business, owner: { ...ownerSafe, twoFactorConfigured: twoFactorSecret != null } },
  });
}));

// ── PATCH /api/v1/internal/registrations/:id/featured ───────────────────────
// Toggle the isFeatured flag for a business, respecting maxBusinessesShown cap.
internalRouter.patch("/registrations/:id/featured", asyncHandler(async (req, res) => {
  const parsed = z.object({ isFeatured: z.boolean() }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "isFeatured (boolean) is required" } });
    return;
  }

  const businessId = param(req, "id");
  const business = await prisma.business.findUnique({
    where: { id: businessId },
    select: { id: true, isFeatured: true },
  });

  if (!business) {
    res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Business not found" } });
    return;
  }

  // Enforce the maxBusinessesShown cap when turning featured ON
  if (parsed.data.isFeatured && !business.isFeatured) {
    const config = await prisma.homepageConfig.findUnique({ where: { id: "singleton" } });
    const cap = config?.maxBusinessesShown ?? 20;
    const currentFeaturedCount = await prisma.business.count({ where: { isFeatured: true } });
    if (currentFeaturedCount >= cap) {
      res.status(409).json({
        success: false,
        error: { code: "FEATURED_CAP_REACHED", message: `Max featured businesses (${cap}) already reached` },
      });
      return;
    }
  }

  const updated = await prisma.business.update({
    where: { id: businessId },
    data: { isFeatured: parsed.data.isFeatured },
    select: { id: true, isFeatured: true },
  });

  res.json({ success: true, data: updated });
}));

// ── PATCH /api/v1/internal/registrations/:id ────────────────────────────────
// Approve, reject (suspend), or update status of a business registration.
const updateRegistrationSchema = z.object({
  status: z.enum(["approved", "suspended"]),
  reason: z.string().optional(),
});

internalRouter.patch("/registrations/:id", asyncHandler(async (req, res) => {
  const parsed = updateRegistrationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "Invalid request body", details: parsed.error.flatten() },
    });
    return;
  }

  const business = await prisma.business.findUnique({
    where: { id: param(req, "id") },
    select: { id: true, status: true, ownerId: true },
  });

  if (!business) {
    res.status(404).json({
      success: false,
      error: { code: "NOT_FOUND", message: "Business not found" },
    });
    return;
  }

  const { status, reason } = parsed.data;

  const updated = await prisma.business.update({
    where: { id: business.id },
    data: { status },
    include: {
      owner: {
        select: { id: true, firstName: true, lastName: true, email: true },
      },
    },
  });

  // If approved, mark the owner as verified
  if (status === "approved") {
    await prisma.user.update({
      where: { id: business.ownerId },
      data: { isVerified: true },
    });
  }

  const actionMap = { approved: "BUSINESS_APPROVED", suspended: "BUSINESS_SUSPENDED" };
  await logAudit({
    actorId: req.user.sub,
    action: actionMap[status],
    targetId: business.id,
    entityType: "registration",
    businessId: business.id,
    metadata: { previousStatus: business.status, newStatus: status, reason },
  });

  res.json({ success: true, data: updated });
}));

// ── PUT /api/v1/internal/registrations/:id/subscription ────────────────────
// `subscriptionModelId` is an opaque string here, deliberately not `.uuid()`.
// The column is `String @id @default(uuid())`, but the three seeded plans carry
// ids that only *look* like UUIDs — `p1000000-0000-4000-8000-000000000001`,
// where `p` is not a hex digit — so `.uuid()` rejected every plan a seeded
// database actually holds, and no plan could be assigned at all: a 400
// VALIDATION_ERROR before the handler ever ran. Existence is the check that
// matters and the handler does it properly below — a plan that does not exist
// answers 404 `Plan not found` — and the sibling config endpoints already take
// this same id as `z.string().min(1)`. → DISC-28 for the seeded ids themselves.
const changeSubscriptionSchema = z.object({
  subscriptionModelId: z.string().min(1).max(64),
});

internalRouter.put("/registrations/:id/subscription", asyncHandler(async (req, res) => {
  const parsed = changeSubscriptionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "Invalid request body", details: parsed.error.flatten() },
    });
    return;
  }

  const businessId = param(req, "id");
  const { subscriptionModelId } = parsed.data;

  const [business, planModel] = await Promise.all([
    prisma.business.findUnique({ where: { id: businessId }, select: { id: true } }),
    prisma.subscriptionModel.findUnique({ where: { id: subscriptionModelId } }),
  ]);

  if (!business) {
    res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Business not found" } });
    return;
  }
  if (!planModel) {
    res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Plan not found" } });
    return;
  }

  const subscription = await prisma.subscription.upsert({
    where: { businessId },
    update: {
      subscriptionModelId: planModel.id,
      plan: planModel.name,
      monthlyFee: planModel.monthlyPrice,
    },
    create: {
      businessId,
      subscriptionModelId: planModel.id,
      plan: planModel.name,
      status: planModel.trialDays > 0 ? "trial" : "active",
      monthlyFee: planModel.monthlyPrice,
      startDate: new Date(),
      trialEndDate: planModel.trialDays > 0
        ? new Date(Date.now() + planModel.trialDays * 86400000)
        : null,
      nextBillingDate: planModel.trialDays > 0
        ? new Date(Date.now() + planModel.trialDays * 86400000)
        : new Date(),
    },
    include: { subscriptionModel: true },
  });

  res.json({ success: true, data: subscription });
}));

// ═════════════════════════════════════════════════════════════════════════════
// BUSINESSES (approved)
// ═════════════════════════════════════════════════════════════════════════════

// ── GET /api/v1/internal/businesses ─────────────────────────────────────────
// List all businesses with search and filter.
internalRouter.get("/businesses", asyncHandler(async (req, res) => {
  const search = (req.query.search as string) ?? "";
  const statusRaw = req.query.status as string | undefined;
  const subscriptionModelId = req.query.subscriptionModelId as string | undefined;
  const page = Math.max(1, parseInt(req.query.page as string) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit as string) || 20));
  const offset = (page - 1) * limit;

  const where: Record<string, unknown> = {};

  // Multi-status filter (comma-separated, e.g. "pending,approved")
  const statuses = statusRaw ? statusRaw.split(',').filter(Boolean) : [];
  if (statuses.length === 1) {
    where.status = statuses[0];
  } else if (statuses.length > 1) {
    where.status = { in: statuses };
  }

  // Subscription model filter
  if (subscriptionModelId === 'none') {
    where.subscription = { is: null };
  } else if (subscriptionModelId) {
    where.subscription = { subscriptionModelId };
  }

  if (search) {
    where.OR = [
      { name: { contains: search, mode: "insensitive" } },
      { city: { contains: search, mode: "insensitive" } },
      { email: { contains: search, mode: "insensitive" } },
    ];
  }

  const [businesses, total] = await Promise.all([
    prisma.business.findMany({
      where,
      include: {
        owner: {
          select: { id: true, firstName: true, lastName: true, email: true, phone: true, twoFactorEnabled: true, twoFactorSecret: true },
        },
        subscription: {
          select: {
            plan: true,
            status: true,
            startDate: true,
            trialEndDate: true,
            subscriptionModel: { select: { trialDays: true } },
          },
        },
        _count: {
          select: {
            staff: true,
            services: true,
            bookings: true,
            // Used by the onboardingCompleted flag below — any row means the
            // client got past the "configure availability" step.
            businessHours: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
      skip: offset,
      take: limit,
    }),
    prisma.business.count({ where }),
  ]);

  // Active-staff count (separate query — Prisma's filtered counts aren't
  // available in the include's _count.select). Cheap: one grouped query.
  const businessIds = businesses.map((b) => b.id);
  const activeStaffByBiz = new Map<string, number>();
  if (businessIds.length > 0) {
    const grouped = await prisma.staffMember.groupBy({
      by: ["businessId"],
      where: { businessId: { in: businessIds }, isActive: true },
      _count: { _all: true },
    });
    for (const g of grouped) {
      activeStaffByBiz.set(g.businessId, g._count._all);
    }
  }

  // Compute total earnings per business (sum of service snapshot price)
  const earningsMap = new Map<string, number>();
  if (businessIds.length > 0) {
    const completedBookings = await prisma.booking.findMany({
      where: {
        businessId: { in: businessIds },
        status: { in: ["confirmed", "completed"] },
        startTime: { lt: new Date() },
        cancelledAt: null,
      },
      select: { businessId: true, serviceSnapshot: true },
    });
    for (const b of completedBookings) {
      // This read assumed a string price, so every number-typed row — the
      // whole manual-booking path and the seed — counted as 0. → DISC-03
      const { price } = readServiceSnapshot(b.serviceSnapshot);
      earningsMap.set(b.businessId, (earningsMap.get(b.businessId) ?? 0) + price);
    }
  }

  res.json({
    success: true,
    data: {
      items: businesses.map((b) => {
        // Strip the raw TOTP secret — expose only whether 2FA has been configured.
        const { twoFactorSecret, ...ownerSafe } = b.owner;
        const twoFactorConfigured = twoFactorSecret != null;

        // Authoritative onboarding-completed signal computed by the shared pure
        // helper (see src/lib/compute-onboarding.ts for full criteria docs).
        const onboardingCompleted = computeOnboardingCompleted({
          twoFactorConfigured,
          logoUrl: b.logoUrl,
          name: b.name,
          description: b.description,
          phone: b.phone,
          phone2: b.phone2,
          activeStaffCount: activeStaffByBiz.get(b.id) ?? 0,
          businessHoursCount: b._count.businessHours,
          servicesCount: b._count.services,
          bookingsCount: b._count.bookings,
        });

        return {
          ...b,
          owner: { ...ownerSafe, twoFactorConfigured },
          totalEarnings: earningsMap.get(b.id) ?? 0,
          onboardingCompleted,
        };
      }),
      total,
      page,
      totalPages: Math.ceil(total / limit),
    },
  });
}));

// ── GET /api/v1/internal/businesses/:id ─────────────────────────────────────
internalRouter.get("/businesses/:id", asyncHandler(async (req, res) => {
  const business = await prisma.business.findUnique({
    where: { id: param(req, "id") },
    include: {
      owner: {
        select: { id: true, firstName: true, lastName: true, email: true, phone: true },
      },
      balance: true,
      _count: { select: { staff: true, services: true, bookings: true, reviews: true } },
    },
  });

  if (!business) {
    res.status(404).json({
      success: false,
      error: { code: "NOT_FOUND", message: "Business not found" },
    });
    return;
  }

  res.json({ success: true, data: business });
}));

// ── PATCH /api/v1/internal/businesses/:id ───────────────────────────────────
// Internal admin can edit business profile fields.
const updateBusinessSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  description: z.string().max(250).optional().nullable(),
  address: z.string().optional().nullable(),
  city: z.string().optional().nullable(),
  phone: z.string().optional().nullable(),
  phone2: z.string().optional().nullable(),
  email: z.string().email().optional().nullable(),
  ebms: z.string().optional().nullable(),
  edbs: z.string().optional().nullable(),
  website: z.string().optional().nullable(),
  mapsUrl: z.string().optional().nullable(),
  facebook: z.string().optional().nullable(),
  instagram: z.string().optional().nullable(),
  tiktok: z.string().optional().nullable(),
  logoUrl: z.string().url().optional().nullable(),
  slug: z.string().regex(/^[a-z0-9.-]+$/).optional(),
  status: z.enum(["pending", "approved", "suspended"]).optional(),
  isOnlineBookingEnabled: z.boolean().optional(),
});

internalRouter.patch("/businesses/:id", asyncHandler(async (req, res) => {
  const parsed = updateBusinessSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "Invalid request body", details: parsed.error.flatten() },
    });
    return;
  }

  const existing = await prisma.business.findUnique({
    where: { id: param(req, "id") },
    select: { id: true },
  });

  if (!existing) {
    res.status(404).json({
      success: false,
      error: { code: "NOT_FOUND", message: "Business not found" },
    });
    return;
  }

  const updated = await prisma.business.update({
    where: { id: param(req, "id") },
    data: parsed.data,
  });

  await logAudit({
    actorId: req.user.sub,
    action: "BUSINESS_EDITED",
    targetId: updated.id,
    metadata: { fields: Object.keys(parsed.data) },
  });

  res.json({ success: true, data: updated });
}));

// ── POST /api/v1/internal/businesses ────────────────────────────────────────
// Internal admin creates a business manually — auto-approved, no review needed.
const createBusinessInternalSchema = z.object({
  firstName: z.string().min(1).max(100),
  lastName: z.string().min(1).max(100),
  email: z.string().email(),
  phone: z.string().regex(/^07\d{7}$/),
  password: z.string().min(8).max(128),
  businessName: z.string().min(1).max(200),
  address: z.string().optional(),
  city: z.string().optional(),
  ebms: z.string().regex(/^\d{7}$/),
  edbs: z.string().regex(/^\d{13}$/),
  businessPhone: z.string().regex(/^07\d{7}$/).optional(),
  businessEmail: z.string().email().optional().or(z.literal("")),
  logoUrl: z.string().url().optional().or(z.literal("")).nullable(),
});

internalRouter.post("/businesses", asyncHandler(async (req, res) => {
  const parsed = createBusinessInternalSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "Invalid request body", details: parsed.error.flatten() },
    });
    return;
  }

  const data = parsed.data;
  const normalizedPhone = normalizePhone(data.phone);

  if (!isValidMKPhone(normalizedPhone)) {
    res.status(400).json({
      success: false,
      error: { code: "INVALID_PHONE", message: "Phone must be a valid Macedonian number" },
    });
    return;
  }

  const existing = await prisma.user.findFirst({
    where: { OR: [{ email: data.email }, { phone: normalizedPhone }] },
  });
  if (existing) {
    res.status(409).json({
      success: false,
      error: { code: "ALREADY_EXISTS", message: "A user with this email or phone already exists" },
    });
    return;
  }

  const slug = generateBusinessSlug(data.businessName);
  const passwordHash = await bcrypt.hash(data.password, 10);

  const result = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        email: data.email,
        phone: normalizedPhone,
        passwordHash,
        role: "clientAdmin",
        firstName: data.firstName,
        lastName: data.lastName,
        isVerified: true,
      },
    });

    const business = await tx.business.create({
      data: {
        ownerId: user.id,
        slug,
        name: data.businessName,
        address: data.address ?? null,
        city: data.city ?? null,
        ebms: data.ebms ?? null,
        edbs: data.edbs ?? null,
        phone: data.businessPhone ? normalizePhone(data.businessPhone) : null,
        email: data.businessEmail ?? null,
        logoUrl: data.logoUrl || null,
        status: "approved",
      },
    });

    await tx.businessBalance.create({ data: { businessId: business.id, balance: 0 } });

    return { user, business };
  });

  await logAudit({
    actorId: req.user.sub,
    action: "BUSINESS_CREATED_BY_ADMIN",
    targetId: result.business.id,
    metadata: { businessName: result.business.name, ownerEmail: result.user.email },
  });

  res.status(201).json({
    success: true,
    data: {
      userId: result.user.id,
      businessId: result.business.id,
      businessSlug: result.business.slug,
      status: result.business.status,
    },
  });
}));

// ═════════════════════════════════════════════════════════════════════════════
// DASHBOARD STATS
// ═════════════════════════════════════════════════════════════════════════════

// ═════════════════════════════════════════════════════════════════════════════
// APPOINTMENTS (all bookings across the platform)
// ═════════════════════════════════════════════════════════════════════════════

// ── GET /api/v1/internal/appointments ───────────────────────────────────────
internalRouter.get("/appointments", asyncHandler(async (req, res) => {
  const q = (req.query.q as string) ?? "";
  const upcoming = req.query.upcoming === "1";
  const businessFilter = ((req.query.businessFilter as string) || (req.query.businessName as string)) ?? "";
  const dateFrom = (req.query.dateFrom as string) ?? "";
  const dateTo = (req.query.dateTo as string) ?? "";
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 20));
  const offset = Math.max(0, parseInt(req.query.offset as string) || 0);

  const where: Record<string, unknown> = {};

  // Date range filter (overrides the upcoming filter when set)
  if (dateFrom || dateTo) {
    const timeFilter: Record<string, unknown> = {};
    if (dateFrom) timeFilter.gte = new Date(dateFrom + "T00:00:00");
    if (dateTo) {
      const end = new Date(dateTo + "T23:59:59");
      timeFilter.lte = end;
    }
    where.startTime = timeFilter;
  } else if (upcoming) {
    where.startTime = { gte: new Date() };
  }

  if (q) {
    where.OR = [
      { customerName: { contains: q, mode: "insensitive" } },
      { customerPhone: { contains: q } },
      { bookingToken: { contains: q, mode: "insensitive" } },
    ];
  }

  if (businessFilter) {
    where.business = { name: { contains: businessFilter, mode: "insensitive" } };
  }

  const [bookings, total] = await Promise.all([
    prisma.booking.findMany({
      where,
      include: {
        business: { select: { id: true, name: true } },
        service: { select: { name: true } },
        staff: { select: { firstName: true, lastName: true } },
        payment: { select: { amount: true, status: true, type: true } },
      },
      orderBy: { startTime: "desc" },
      skip: offset,
      take: limit,
    }),
    prisma.booking.count({ where }),
  ]);

  const items = bookings.map((b) => {
    const snappedPrice = b.serviceSnapshot == null ? null : readServiceSnapshot(b.serviceSnapshot).price;
    return {
      id: b.id,
      startsAt: b.startTime.toISOString(),
      bookedAt: b.createdAt.toISOString(),
      status: b.status,
      depositAmount:
        b.payment?.status === "completed" && b.payment?.type === "deposit"
          ? Number(b.payment.amount)
          : null,
      servicePrice: snappedPrice != null && Number.isFinite(snappedPrice) ? snappedPrice : null,
      customerName: b.customerName || null,
      customerPhone: b.customerPhone,
      serviceName: b.service.name,
      staffName: b.staff ? `${b.staff.firstName} ${b.staff.lastName}` : null,
      businessName: b.business.name,
      businessId: b.businessId,
      bookingToken: b.bookingToken ?? null,
      cancellationInitiator: b.cancellationInitiator ?? null,
    };
  });

  res.json({ items, total, hasMore: offset + items.length < total });
}));

// ── PATCH /api/v1/internal/appointments/:id ──────────────────────────────────
//
// This was the only handler in the router that validated nothing: it read its
// seven fields off `req.body` behind a type assertion, which is a promise to the
// compiler and no check at all at runtime. Two consequences. `customerPhone` was
// stored exactly as sent, breaking the E.164 invariant (→ FIX-33), and a
// malformed `date` or `time` reached `mkLocalToUtc()` to become an Invalid Date
// rather than a 400.
//
// Mirrors the client twin (`updateAppointmentSchema`) field for field, with one
// deliberate difference: `status` stays a plain string where the twin uses
// `z.literal("cancelled")`. This handler special-cases `"cancelled"` and ignores
// every other value, so narrowing it would start rejecting bodies the internal
// edit modal already sends. The narrowness of this endpoint relative to its twin
// is DISC-21 and is not addressed here.
//
// → FIX-33, IMP-35
const updateInternalAppointmentSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  time: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  customerName: z.string().min(1).max(200).optional(),
  customerPhone: customerPhoneStoredSchema.optional(),
  notes: z.string().nullable().optional(),
  status: z.string().optional(),
  sendSmsNotification: z.boolean().optional(),
});

internalRouter.patch("/appointments/:id", asyncHandler(async (req, res) => {
  const id = req.params.id as string;
  const parsed = updateInternalAppointmentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Invalid body", details: parsed.error.flatten() } });
    return;
  }
  const { date, time, customerName, customerPhone, notes, status, sendSmsNotification } = parsed.data;

  const booking = await prisma.booking.findUnique({
    where: { id },
    include: { business: { select: { name: true } }, service: { select: { name: true } } },
  });
  if (!booking) {
    res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Booking not found" } });
    return;
  }

  if (status === "cancelled") {
    const cancelled = await prisma.booking.update({
      where: { id },
      data: { status: "cancelled", cancelledAt: new Date(), cancellationInitiator: "business", penaltyAmount: 0 },
    });
    void logAudit({ actorId: req.user.sub, action: "BOOKING_CANCELLED", entityType: "booking", businessId: booking.businessId, metadata: { bookingId: id, initiator: "business", source: "internal" } });
    if (sendSmsNotification && booking.customerPhone) {
      const serviceName = readServiceSnapshot(booking.serviceSnapshot).name;
      const dateFmt = new Intl.DateTimeFormat("mk-MK", { day: "numeric", month: "long", timeZone: "Europe/Skopje" });
      const dateStr = dateFmt.format(booking.startTime);
      const biz = booking.business as { name: string };
      void sendSms(booking.customerPhone, "BOOKING_CANCELLED_BY_BUSINESS", { serviceName, date: dateStr, businessName: biz.name });
    }
    res.json({ success: true, data: cancelled });
    return;
  }

  const updateData: Record<string, unknown> = {};
  // The new window, set only when the submitted one genuinely differs from the
  // stored one. Drives both the conflict check and the SMS. → DISC-18, FEAT-30
  let moved: { start: Date; end: Date } | null = null;
  if (customerName !== undefined) updateData.customerName = customerName;
  if (customerPhone !== undefined) updateData.customerPhone = customerPhone;
  if (notes !== undefined) updateData.notes = notes;
  if (date || time) {
    // The submitted date and time are Skopje wall clock, as typed by the admin.
    // mkLocalToUtc() names that instant without ever reading the host timezone;
    // new Date(y, mo - 1, d, h, min) parsed them in the *server*'s zone, so every
    // internally rescheduled appointment moved by Skopje's offset — 1h in winter,
    // 2h in summer, on the UTC containers production runs. → FIX-22, same family
    // as FIX-05.
    //
    // Either half may be omitted, and the other falls back to what the booking
    // already holds, rendered back into Skopje wall clock. The client twin has
    // always done this; requiring both meant a time-only or date-only move was
    // accepted with a 200 and then silently ignored. → DISC-18
    const newStart = mkLocalToUtc(date ?? mkDateStr(booking.startTime), time ?? mkTimeStr(booking.startTime));
    const durationMs = booking.endTime.getTime() - booking.startTime.getTime();
    const newEnd = new Date(newStart.getTime() + durationMs);
    updateData.startTime = newStart;
    updateData.endTime = newEnd;
    // Only a changed start instant is a reschedule the customer needs to hear
    // about. The edit form resubmits the current date and time alongside a note
    // or a name, and "your appointment has moved" to the slot it already holds
    // reads as a mistake.
    if (newStart.getTime() !== booking.startTime.getTime()) moved = { start: newStart, end: newEnd };
  }

  // A move re-occupies a slot, so it is held to the same no-overlap rule as the
  // business's own staff rescheduling through /client: the business's
  // allowDoubleBooking flag decides, never the caller's role. This endpoint used
  // to write the new window straight through — no transaction, no conflict
  // query, the flag never consulted — so a platform admin could silently stack
  // two appointments on one staff member at a business with overbooking off.
  // → DISC-18, ADR-0009
  //
  // Only a genuine move is checked. A name or note edit must stay possible on a
  // booking that already overlaps (created under the flag, or before the rule),
  // and the booking excludes itself, so re-submitting its own window — which the
  // edit form does on every save — never collides with its own old slot.
  let updated;
  try {
    updated = await prisma.$transaction(async (tx) => {
      if (moved) {
        const business = await tx.business.findUnique({
          where: { id: booking.businessId },
          select: { allowDoubleBooking: true },
        });
        if (!business?.allowDoubleBooking) {
          const conflict = await tx.booking.findFirst({
            where: slotConflictWhere(booking.staffId, moved.start, moved.end, booking.id),
          });
          if (conflict) throw new Error("SLOT_CONFLICT");
        }
      }
      return tx.booking.update({ where: { id }, data: updateData });
    });
  } catch (err) {
    if (err instanceof Error && err.message === "SLOT_CONFLICT") {
      res.status(409).json({ success: false, error: { code: "SLOT_CONFLICT", message: "This time slot is already booked" } });
      return;
    }
    throw err;
  }
  void logAudit({ actorId: req.user.sub, action: "BOOKING_UPDATED", entityType: "booking", businessId: booking.businessId, metadata: { bookingId: id } });

  // Until FEAT-30 nothing told the customer their appointment had moved — this
  // endpoint and its client twin both texted only on cancellation, so a move
  // was announced by the 24h reminder or not at all. Honours the same
  // sendSmsNotification flag the cancellation branch above does, and is
  // fire-and-forget for the same reason: a dead gateway must not fail the edit.
  if (moved && sendSmsNotification && booking.customerPhone) {
    const serviceName = readServiceSnapshot(booking.serviceSnapshot).name;
    const dateFmt = new Intl.DateTimeFormat("mk-MK", { day: "numeric", month: "long", timeZone: "Europe/Skopje" });
    const timeFmt = new Intl.DateTimeFormat("mk-MK", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Europe/Skopje" });
    const bizName = (booking.business as { name: string } | null)?.name ?? "";
    void sendSms(booking.customerPhone, "BOOKING_RESCHEDULED", {
      serviceName,
      date: dateFmt.format(moved.start),
      time: timeFmt.format(moved.start),
      businessName: bizName,
    });
  }

  res.json({ success: true, data: updated });
}));

// ── GET /api/v1/internal/dashboard/trends ────────────────────────────────────
internalRouter.get("/dashboard/trends", asyncHandler(async (req, res) => {
  const WEEKS = 12;
  const now = new Date();
  // Anchor to Monday of this week
  const thisMonday = new Date(now);
  const dayOfWeek = thisMonday.getDay() === 0 ? 6 : thisMonday.getDay() - 1;
  thisMonday.setDate(thisMonday.getDate() - dayOfWeek);
  thisMonday.setHours(0, 0, 0, 0);

  const result: Array<{ week: string; new: number; cancelled: number }> = [];
  for (let i = WEEKS - 1; i >= 0; i--) {
    const weekStart = new Date(thisMonday);
    weekStart.setDate(weekStart.getDate() - i * 7);
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 7);

    const [newCount, cancelledCount] = await Promise.all([
      prisma.booking.count({ where: { createdAt: { gte: weekStart, lt: weekEnd } } }),
      prisma.booking.count({ where: { cancelledAt: { gte: weekStart, lt: weekEnd } } }),
    ]);
    result.push({ week: weekStart.toISOString().slice(0, 10), new: newCount, cancelled: cancelledCount });
  }
  res.json({ success: true, data: result });
}));

// ── GET /api/v1/internal/dashboard/booking-trends ────────────────────────────
// Returns manual vs online booking counts for the selected period.
// period=week  → last 7 days, one point per day
// period=month → current calendar month, one point per day
// period=year  → since 1 Jan, one point per month
// period=all   → last 8 weeks (default), one point per week
internalRouter.get("/dashboard/booking-trends", asyncHandler(async (req, res) => {
  const period = (req.query.period as string) ?? "all";
  const now = new Date();

  // Determine the date range to fetch from
  let fromDate: Date;
  const groupBy: "day" | "month" | "week" =
    period === "week" || period === "month" ? "day"
    : period === "year" ? "month"
    : "week";

  if (period === "week") {
    fromDate = new Date(now);
    fromDate.setDate(now.getDate() - 6);
    fromDate.setHours(0, 0, 0, 0);
  } else if (period === "month") {
    fromDate = new Date(now.getFullYear(), now.getMonth(), 1);
    fromDate.setHours(0, 0, 0, 0);
  } else if (period === "year") {
    fromDate = new Date(now.getFullYear(), 0, 1);
    fromDate.setHours(0, 0, 0, 0);
  } else {
    // all: last 8 weeks
    fromDate = new Date(now);
    fromDate.setDate(now.getDate() - 56);
    fromDate.setHours(0, 0, 0, 0);
  }

  // Single query — fetch all bookings in the range and group in JS
  const bookings = await prisma.booking.findMany({
    where: { createdAt: { gte: fromDate } },
    select: { createdAt: true, bookingToken: true },
    orderBy: { createdAt: "asc" },
  });

  const localeKey = (d: Date): string => {
    if (groupBy === "day")   return d.toLocaleDateString("en-CA", { timeZone: "Europe/Skopje" }); // "2026-05-26"
    if (groupBy === "month") return d.toLocaleDateString("en-CA", { timeZone: "Europe/Skopje" }).substring(0, 7); // "2026-05"
    // week: anchor to Monday
    const copy = new Date(d);
    const dow = copy.getDay() === 0 ? 6 : copy.getDay() - 1;
    copy.setDate(copy.getDate() - dow);
    return copy.toLocaleDateString("en-CA", { timeZone: "Europe/Skopje" });
  };

  const buckets = new Map<string, { manual: number; online: number }>();
  for (const b of bookings) {
    const k = localeKey(b.createdAt);
    if (!buckets.has(k)) buckets.set(k, { manual: 0, online: 0 });
    const bucket = buckets.get(k)!;
    if (b.bookingToken) bucket.online++; else bucket.manual++;
  }

  type Trend = { label: string; manual: number; online: number };
  const trends: Trend[] = [];

  if (groupBy === "day") {
    const cursor = new Date(fromDate);
    while (cursor <= now) {
      const k = cursor.toLocaleDateString("en-CA", { timeZone: "Europe/Skopje" });
      const b = buckets.get(k) ?? { manual: 0, online: 0 };
      const label = cursor.toLocaleDateString("en-GB", { day: "2-digit", month: "short", timeZone: "Europe/Skopje" });
      trends.push({ label, ...b });
      cursor.setDate(cursor.getDate() + 1);
    }
  } else if (groupBy === "month") {
    for (let m = 0; m <= now.getMonth(); m++) {
      const d = new Date(now.getFullYear(), m, 1);
      const k = d.toLocaleDateString("en-CA", { timeZone: "Europe/Skopje" }).substring(0, 7);
      const b = buckets.get(k) ?? { manual: 0, online: 0 };
      const label = d.toLocaleDateString("en-GB", { month: "short" });
      trends.push({ label, ...b });
    }
  } else {
    // 8 weeks: anchor to Monday
    const thisMonday = new Date(now);
    const dow = thisMonday.getDay() === 0 ? 6 : thisMonday.getDay() - 1;
    thisMonday.setDate(thisMonday.getDate() - dow);
    thisMonday.setHours(0, 0, 0, 0);
    for (let i = 7; i >= 0; i--) {
      const weekStart = new Date(thisMonday);
      weekStart.setDate(weekStart.getDate() - i * 7);
      const k = weekStart.toLocaleDateString("en-CA", { timeZone: "Europe/Skopje" });
      const b = buckets.get(k) ?? { manual: 0, online: 0 };
      const label = weekStart.toLocaleDateString("en-GB", { day: "2-digit", month: "short", timeZone: "Europe/Skopje" });
      trends.push({ label, ...b });
    }
  }

  res.json({ success: true, data: { period, trends } });
}));

// ═════════════════════════════════════════════════════════════════════════════
// SUBSCRIPTIONS
// ═════════════════════════════════════════════════════════════════════════════

// ── GET /api/v1/internal/subscriptions ──────────────────────────────────────
internalRouter.get("/subscriptions", asyncHandler(async (req, res) => {
  const status = req.query.status as string | undefined;
  const page = Math.max(1, parseInt(req.query.page as string) || 1);
  const limit = 20;
  const offset = (page - 1) * limit;

  const where = status ? { status } : {};

  const [subs, total] = await Promise.all([
    prisma.subscription.findMany({
      where,
      include: { business: { select: { id: true, name: true } } },
      orderBy: { createdAt: "desc" },
      skip: offset,
      take: limit,
    }),
    prisma.subscription.count({ where }),
  ]);

  const items = subs.map((s) => ({
    id: s.id,
    businessId: s.businessId,
    businessName: s.business.name,
    plan: s.plan,
    status: s.status,
    monthlyFee: Number(s.monthlyFee),
    startDate: s.startDate.toISOString(),
    nextBillingDate: s.nextBillingDate?.toISOString() ?? null,
    notes: s.notes,
  }));

  res.json({ success: true, data: { items, total, page, totalPages: Math.ceil(total / limit) } });
}));

// ═════════════════════════════════════════════════════════════════════════════
// PAYOUTS
// ═════════════════════════════════════════════════════════════════════════════

// ── GET /api/v1/internal/payouts ─────────────────────────────────────────────
// Legacy: this endpoint returns the items unwrapped (no `data` envelope).
// Existing internal portal code consumes that shape, so don't change it
// without also updating the portal.
internalRouter.get("/payouts", asyncHandler(async (_req, res) => {
  res.json({ items: await listPayouts() });
}));

// ── POST /api/v1/internal/payouts ────────────────────────────────────────────
const createPayoutSchema = z.object({
  businessId: z.string().uuid(),
  periodFrom: z.string(),
  periodTo: z.string(),
  depositsCollected: z.number().min(0),
  subscriptionFee: z.number().min(0),
  amountSent: z.number().min(0),
  notes: z.string().optional().nullable(),
});

internalRouter.post("/payouts", asyncHandler(async (req, res) => {
  const parsed = createPayoutSchema.safeParse(req.body);
  if (!parsed.success) return badRequest(res, "Invalid request body");

  const result = await createPayout(parsed.data);
  if (result.kind === "business_not_found") return notFound(res, "Business not found");

  // Legacy shape: payout fields returned at the top level (no envelope).
  res.json(result.payout);
}));

// ── GET /api/v1/internal/businesses/:id/deposit-summary ──────────────────────
internalRouter.get("/businesses/:id/deposit-summary", asyncHandler(async (req, res) => {
  const { from, to } = req.query;
  if (!from || !to) return badRequest(res, "from and to are required");

  const summary = await getDepositSummary(
    param(req, "id"),
    new Date(from as string),
    new Date(to as string),
  );
  return ok(res, summary);
}));

// ═════════════════════════════════════════════════════════════════════════════
// DASHBOARD STATS
// ═════════════════════════════════════════════════════════════════════════════

// ── GET /api/v1/internal/dashboard ──────────────────────────────────────────
internalRouter.get("/dashboard", asyncHandler(async (_req, res) => {
  const WEEKS = 8;
  const now = new Date();
  // Anchor to Monday of this week
  const thisMonday = new Date(now);
  const dow = thisMonday.getDay() === 0 ? 6 : thisMonday.getDay() - 1;
  thisMonday.setDate(thisMonday.getDate() - dow);
  thisMonday.setHours(0, 0, 0, 0);

  const [
    pendingCount,
    approvedCount,
    suspendedCount,
    totalUsers,
    totalBookings,
  ] = await Promise.all([
    prisma.business.count({ where: { status: "pending" } }),
    prisma.business.count({ where: { status: "approved" } }),
    prisma.business.count({ where: { status: "suspended" } }),
    prisma.user.count(),
    prisma.booking.count(),
  ]);

  // Build weekly manual vs online trend (last 8 weeks)
  const bookingTrends: Array<{ week: string; manual: number; online: number }> = [];
  for (let i = WEEKS - 1; i >= 0; i--) {
    const weekStart = new Date(thisMonday);
    weekStart.setDate(weekStart.getDate() - i * 7);
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 7);

    const [manual, online] = await Promise.all([
      prisma.booking.count({ where: { createdAt: { gte: weekStart, lt: weekEnd }, bookingToken: null } }),
      prisma.booking.count({ where: { createdAt: { gte: weekStart, lt: weekEnd }, bookingToken: { not: null } } }),
    ]);
    bookingTrends.push({ week: weekStart.toISOString().slice(0, 10), manual, online });
  }

  res.json({
    success: true,
    data: {
      businesses: { pending: pendingCount, approved: approvedCount, suspended: suspendedCount },
      totalUsers,
      totalBookings,
      bookingTrends,
    },
  });
}));

// ═════════════════════════════════════════════════════════════════════════════
// IMPERSONATION
// ═════════════════════════════════════════════════════════════════════════════

// ── POST /api/v1/internal/impersonate ────────────────────────────────────────
// Generate a short-lived access token for a client business owner so an
// internal admin can "login as" them in a separate browser tab.
//
// internalAdmin ONLY — the PRD forbids internalManager from impersonating.
// This route-level guard is the hard gate; impersonateUser() re-checks the
// actor role as defense-in-depth so the rule can't be lost in a refactor.
const impersonateSchema = z.object({ userId: z.string().uuid() });

internalRouter.post("/impersonate", requireRole("internalAdmin"), asyncHandler(async (req, res) => {
  const parsed = impersonateSchema.safeParse(req.body);
  if (!parsed.success) return badRequest(res, "userId is required");

  const result = await impersonateUser(req.user.sub, parsed.data.userId, req.user.role);
  switch (result.kind) {
    case "forbidden_actor":
      return error(res, 403, "FORBIDDEN", "Only internal admins may impersonate");
    case "not_found":
      return notFound(res, "Client user not found");
    case "no_business_scope":
      return notFound(res, "No business scope for this user");
    case "ok":
      return ok(res, { token: result.token, user: result.user });
  }
}));

// ═════════════════════════════════════════════════════════════════════════════
// USER MANAGEMENT
// ═════════════════════════════════════════════════════════════════════════════

// ── POST /api/v1/internal/users/:userId/reset-password ───────────────────────
const resetPasswordSchema = z.object({
  newPassword: z.string().min(8).max(128),
});

internalRouter.post("/users/:userId/reset-password", asyncHandler(async (req, res) => {
  const parsed = resetPasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "newPassword (min 8 chars) is required" },
    });
    return;
  }

  const user = await prisma.user.findUnique({
    where: { id: param(req, "userId") },
    select: { id: true, email: true, firstName: true, lastName: true, role: true },
  });

  if (!user) {
    res.status(404).json({
      success: false,
      error: { code: "NOT_FOUND", message: "User not found" },
    });
    return;
  }

  // Privilege-escalation guard: an internalManager must not be able to reset an
  // internal account's password (which would let them seize an internalAdmin
  // session). Only internalAdmin may reset internal-role users.
  const targetIsInternal = user.role === "internalAdmin" || user.role === "internalManager";
  if (targetIsInternal && req.user.role !== "internalAdmin") {
    res.status(403).json({
      success: false,
      error: { code: "FORBIDDEN", message: "Only internal admins may reset an internal account" },
    });
    return;
  }

  const passwordHash = await bcrypt.hash(parsed.data.newPassword, 10);
  await prisma.user.update({ where: { id: user.id }, data: { passwordHash } });

  // Revoke all active refresh tokens so existing sessions are invalidated
  await prisma.refreshToken.updateMany({
    where: { userId: user.id, revokedAt: null },
    data: { revokedAt: new Date() },
  });

  await logAudit({
    actorId: req.user.sub,
    action: "PASSWORD_RESET_BY_ADMIN",
    targetId: user.id,
    entityType: "customer",
    metadata: { targetEmail: user.email, targetName: `${user.firstName} ${user.lastName}` },
  });

  res.json({ success: true, data: null });
}));

// ═════════════════════════════════════════════════════════════════════════════
// ADMIN NOTIFICATIONS
// ═════════════════════════════════════════════════════════════════════════════

// ── GET /api/v1/internal/notifications/bell ─────────────────────────────────
// Returns bell-dropdown notifications for the authenticated admin user.
internalRouter.get("/notifications/bell", asyncHandler(async (req, res) => {
  const notifications = await getBellNotifications(req.user.sub, req.user.role);
  const unreadCount = await getUnreadCount(req.user.sub, req.user.role);
  res.json({ success: true, data: { notifications, unreadCount } });
}));

// ── POST /api/v1/internal/notifications/:id/read ────────────────────────────
internalRouter.post("/notifications/:id/read", asyncHandler(async (req, res) => {
  const notifId = param(req, "id");
  const existing = await prisma.adminNotification.findUnique({ where: { id: notifId }, select: { id: true } });
  if (!existing) {
    res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Notification not found" } });
    return;
  }
  await markAsRead(notifId, req.user.sub);
  res.json({ success: true, data: null });
}));

// ── POST /api/v1/internal/notifications/read-all ────────────────────────────
internalRouter.post("/notifications/read-all", asyncHandler(async (req, res) => {
  await markAllAsRead(req.user.sub, req.user.role);
  res.json({ success: true, data: null });
}));

// ── GET /api/v1/internal/notifications ──────────────────────────────────────
// Full notification log for the config page (all types, all targets).
internalRouter.get("/notifications", asyncHandler(async (_req, res) => {
  const notifications = await prisma.adminNotification.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      targetBusiness: { select: { name: true } },
      reads: {
        select: {
          userId: true,
          readAt: true,
          user: { select: { firstName: true, lastName: true, role: true } },
        },
      },
    },
  });

  const items = notifications.map((n) => ({
    id: n.id,
    source: n.source,
    category: n.category,
    message: n.message,
    messageKey: n.messageKey,
    messageParams: n.messageParams,
    link: n.link,
    targetAudience: n.targetAudience,
    targetType: n.targetType,
    targetBusinessId: n.targetBusinessId,
    targetBusinessName: n.targetBusiness?.name ?? null,
    isActive: n.isActive,
    createdAt: n.createdAt.toISOString(),
    expiresAt: n.expiresAt?.toISOString() ?? null,
    reads: n.reads.map((r) => ({
      userId: r.userId,
      readAt: r.readAt.toISOString(),
      userName: `${r.user.firstName} ${r.user.lastName}`,
      userRole: r.user.role,
    })),
  }));

  res.json({ success: true, data: items });
}));

// ── POST /api/v1/internal/notifications ─────────────────────────────────────
const createNotificationSchema = z.object({
  message: z.string().min(1).max(500),
  targetType: z.enum(["all", "specific"]).default("all"),
  targetBusinessId: z.string().uuid().nullable().optional(),
  isActive: z.boolean().default(true),
  expiresAt: z.string().nullable().optional(),
});

internalRouter.post("/notifications", asyncHandler(async (req, res) => {
  const parsed = createNotificationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Invalid request body", details: parsed.error.flatten() } });
    return;
  }

  const { message, targetType, targetBusinessId, isActive, expiresAt } = parsed.data;

  if (targetType === "specific" && !targetBusinessId) {
    res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "targetBusinessId required for specific notifications" } });
    return;
  }

  const notification = await createNotification({
    source: "ADMIN",
    category: "ADMIN_MESSAGE",
    message,
    targetAudience: "client",
    targetType,
    targetBusinessId: targetType === "specific" ? (targetBusinessId ?? null) : null,
    createdBy: req.user.sub,
    expiresAt: expiresAt ? new Date(expiresAt) : null,
  });

  // Fetch with business name for response
  const full = await prisma.adminNotification.findUnique({
    where: { id: notification.id },
    include: { targetBusiness: { select: { name: true } } },
  });

  res.status(201).json({
    success: true,
    data: {
      id: notification.id,
      source: notification.source,
      category: notification.category,
      message: notification.message,
      targetAudience: notification.targetAudience,
      targetType: notification.targetType,
      targetBusinessId: notification.targetBusinessId,
      targetBusinessName: full?.targetBusiness?.name ?? null,
      isActive: notification.isActive,
      createdAt: notification.createdAt.toISOString(),
      expiresAt: notification.expiresAt?.toISOString() ?? null,
      reads: [],
    },
  });
}));

// ── PATCH /api/v1/internal/notifications/:id ────────────────────────────────
internalRouter.patch("/notifications/:id", asyncHandler(async (req, res) => {
  const parsed = z.object({ isActive: z.boolean() }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "isActive (boolean) is required" } });
    return;
  }

  const existing = await prisma.adminNotification.findUnique({ where: { id: param(req, "id") }, select: { id: true } });
  if (!existing) {
    res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Notification not found" } });
    return;
  }

  const updated = await prisma.adminNotification.update({
    where: { id: param(req, "id") },
    data: { isActive: parsed.data.isActive },
  });

  res.json({ success: true, data: { id: updated.id, isActive: updated.isActive } });
}));

// ═════════════════════════════════════════════════════════════════════════════
// HOMEPAGE CONFIG
// ═════════════════════════════════════════════════════════════════════════════

// ── GET /api/v1/internal/config/homepage ────────────────────────────────────
internalRouter.get("/config/homepage", asyncHandler(async (_req, res) => {
  const config = await prisma.homepageConfig.findUnique({ where: { id: "singleton" } });

  if (!config) {
    res.json({
      success: true,
      data: { showPricing: true, showSearchAndBusinesses: true, maxBusinessesShown: 20 },
    });
    return;
  }

  res.json({
    success: true,
    data: {
      showPricing: config.showPricing,
      showSearchAndBusinesses: config.showSearchAndBusinesses,
      maxBusinessesShown: config.maxBusinessesShown,
    },
  });
}));

// ═════════════════════════════════════════════════════════════════════════════
// SUBSCRIPTION MODELS (admin CRUD)
// ═════════════════════════════════════════════════════════════════════════════

const subscriptionModelBodySchema = z.object({
  name: z.string().min(1).max(100),
  monthlyPrice: z.number().int().min(0).default(0),
  discount: z.number().int().min(0).max(100).default(0),
  annualDiscount: z.number().int().min(0).max(100).default(0),
  trialDays: z.number().int().min(0).default(0),
  expiryDate: z.string().nullable().optional(),
  features: z.array(z.string()).default([]),
  isActive: z.boolean().default(true),
  isPopular: z.boolean().default(false),
});

// Helper: clear isPopular on all models except the given id (or all if no id)
async function clearPopular(excludeId?: string) {
  await prisma.subscriptionModel.updateMany({
    where: excludeId ? { id: { not: excludeId } } : {},
    data: { isPopular: false },
  });
}

// ── GET /api/v1/internal/config/subscription-models ─────────────────────────
internalRouter.get("/config/subscription-models", asyncHandler(async (_req, res) => {
  const models = await prisma.subscriptionModel.findMany({
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });
  res.json({ success: true, data: models });
}));

// ── GET /api/v1/internal/config/subscription-models/:id ─────────────────────
internalRouter.get("/config/subscription-models/:id", asyncHandler(async (req, res) => {
  const id = param(req, "id");
  const model = await prisma.subscriptionModel.findUnique({ where: { id } });
  if (!model) {
    res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Subscription model not found" } });
    return;
  }
  res.json({ success: true, data: model });
}));

// ── PUT /api/v1/internal/config/subscription-models/reorder ─────────────────
// Body: { ids: string[] } — full ordered list of model IDs
internalRouter.put("/config/subscription-models/reorder", asyncHandler(async (req, res) => {
  const parsed = z.object({ ids: z.array(z.string().min(1)).min(1) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "ids must be a non-empty array of strings" } });
    return;
  }
  await prisma.$transaction(
    parsed.data.ids.map((id, index) =>
      prisma.subscriptionModel.update({ where: { id }, data: { sortOrder: index } })
    )
  );
  res.json({ success: true, data: null });
}));

// ── POST /api/v1/internal/config/subscription-models ────────────────────────
internalRouter.post("/config/subscription-models", asyncHandler(async (req, res) => {
  const parsed = subscriptionModelBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: parsed.error.message } });
    return;
  }
  const { expiryDate, ...rest } = parsed.data;
  // Only one model can be popular — clear others before creating
  if (rest.isPopular) await clearPopular();
  const model = await prisma.subscriptionModel.create({
    data: { ...rest, expiryDate: expiryDate ? new Date(expiryDate) : null },
  });
  res.status(201).json({ success: true, data: model });
}));

// ── PUT /api/v1/internal/config/subscription-models/:id ─────────────────────
internalRouter.put("/config/subscription-models/:id", asyncHandler(async (req, res) => {
  const id = param(req, "id");
  const parsed = subscriptionModelBodySchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: parsed.error.message } });
    return;
  }
  const existing = await prisma.subscriptionModel.findUnique({ where: { id }, select: { id: true } });
  if (!existing) {
    res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Subscription model not found" } });
    return;
  }
  // Only one model can be popular — clear others (but not self) before updating
  if (parsed.data.isPopular) await clearPopular(id);
  const { expiryDate, ...rest } = parsed.data;
  const model = await prisma.subscriptionModel.update({
    where: { id },
    data: {
      ...rest,
      ...(expiryDate !== undefined ? { expiryDate: expiryDate ? new Date(expiryDate) : null } : {}),
    },
  });
  res.json({ success: true, data: model });
}));

// ── DELETE /api/v1/internal/config/subscription-models/:id ──────────────────
internalRouter.delete("/config/subscription-models/:id", asyncHandler(async (req, res) => {
  const id = param(req, "id");
  const existing = await prisma.subscriptionModel.findUnique({ where: { id }, select: { id: true } });
  if (!existing) {
    res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Subscription model not found" } });
    return;
  }
  await prisma.subscriptionModel.delete({ where: { id } });
  res.json({ success: true, data: null });
}));

// ── PUT /api/v1/internal/config/homepage ────────────────────────────────────
const homepageConfigSchema = z.object({
  showPricing: z.boolean(),
  showSearchAndBusinesses: z.boolean(),
  maxBusinessesShown: z.number().int().min(1).max(50),
});

internalRouter.put("/config/homepage", asyncHandler(async (req, res) => {
  const parsed = homepageConfigSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "Invalid config", details: parsed.error.flatten() },
    });
    return;
  }

  const config = await prisma.homepageConfig.upsert({
    where: { id: "singleton" },
    update: parsed.data,
    create: { id: "singleton", ...parsed.data },
  });

  res.json({
    success: true,
    data: {
      showPricing: config.showPricing,
      showSearchAndBusinesses: config.showSearchAndBusinesses,
      maxBusinessesShown: config.maxBusinessesShown,
    },
  });
}));

// ═════════════════════════════════════════════════════════════════════════════
// ACTIVITY LOG (admin view)
// ═════════════════════════════════════════════════════════════════════════════

// ── GET /api/v1/internal/audit-logs ─────────────────────────────────────────
// Admin sees all logs. Optional filters: entityType, businessId.
internalRouter.get("/audit-logs", asyncHandler(async (req, res) => {
  const entityType = req.query.entityType as string | undefined;
  const businessIdFilter = req.query.businessId as string | undefined;
  const page = Math.max(1, parseInt(req.query.page as string) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit as string) || 20));
  const offset = (page - 1) * limit;

  const where: Record<string, unknown> = {};
  if (entityType) where.entityType = entityType;
  if (businessIdFilter) where.businessId = businessIdFilter;

  const [logs, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      include: {
        actor: { select: { id: true, firstName: true, lastName: true, email: true, role: true } },
      },
      orderBy: { createdAt: "desc" },
      skip: offset,
      take: limit,
    }),
    prisma.auditLog.count({ where }),
  ]);

  res.json({
    success: true,
    data: {
      items: logs,
      total,
      page,
      totalPages: Math.ceil(total / limit),
    },
  });
}));

// ── DELETE /api/v1/internal/audit-logs/:id ──────────────────────────────────
// internalAdmin only — hard-delete a single log entry and audit the deletion.
internalRouter.delete("/audit-logs/:id", requireRole("internalAdmin"), asyncHandler(async (req, res) => {
  const logId = param(req, "id");

  const entry = await prisma.auditLog.findUnique({
    where: { id: logId },
    select: { id: true, action: true, actorId: true },
  });

  if (!entry) {
    res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Log entry not found" } });
    return;
  }

  await prisma.auditLog.delete({ where: { id: logId } });

  await logAudit({
    actorId: req.user.sub,
    action: "AUDIT_LOG_DELETED",
    entityType: "system",
    metadata: { deletedLogId: logId, deletedAction: entry.action, deletedActorId: entry.actorId },
  });

  res.json({ success: true, data: null });
}));

// ═════════════════════════════════════════════════════════════════════════════
// 2FA MANAGEMENT (admin)
// ═════════════════════════════════════════════════════════════════════════════

// ── PATCH /api/v1/internal/registrations/:id/2fa ─────────────────────────
// Toggle 2FA on/off for the business owner. The TOTP secret is retained, so a
// disabled account can be re-enabled without the owner re-enrolling.
internalRouter.patch("/registrations/:id/2fa", requireRole("internalAdmin"), asyncHandler(async (req, res) => {
  const parsed = z.object({ enabled: z.boolean() }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "enabled (boolean) is required" } });
    return;
  }

  const business = await prisma.business.findUnique({
    where: { id: param(req, "id") },
    select: { id: true, ownerId: true, name: true },
  });

  if (!business) {
    res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Business not found" } });
    return;
  }

  const owner = await prisma.user.findUnique({
    where: { id: business.ownerId },
    select: { id: true, twoFactorSecret: true },
  });

  if (!owner) {
    res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Owner not found" } });
    return;
  }

  // 2FA can only be toggled once the owner has actually set it up.
  if (!owner.twoFactorSecret) {
    res.status(400).json({ success: false, error: { code: "TWO_FA_NOT_CONFIGURED", message: "This account has not set up 2FA yet" } });
    return;
  }

  await prisma.user.update({
    where: { id: owner.id },
    data: { twoFactorEnabled: parsed.data.enabled },
  });

  // When disabling, revoke trusted devices so they must re-authenticate everywhere.
  // Non-fatal: the main operation (toggling twoFactorEnabled) already succeeded above.
  if (!parsed.data.enabled) {
    await prisma.trustedDevice.deleteMany({ where: { userId: owner.id } }).catch(() => {});
  }

  void logAudit({
    actorId: req.user.sub,
    targetId: owner.id,
    action: parsed.data.enabled ? "TWO_FA_ENABLED_BY_ADMIN" : "TWO_FA_DISABLED_BY_ADMIN",
    entityType: "registration",
    businessId: business.id,
    metadata: { businessName: business.name },
  });

  res.json({ success: true, data: { twoFactorEnabled: parsed.data.enabled } });
}));

// ── POST /api/v1/internal/registrations/:id/2fa/reset ────────────────────
// Wipe the TOTP secret entirely — the owner must set up 2FA again from scratch.
internalRouter.post("/registrations/:id/2fa/reset", requireRole("internalAdmin"), asyncHandler(async (req, res) => {
  const business = await prisma.business.findUnique({
    where: { id: param(req, "id") },
    select: { id: true, ownerId: true, name: true },
  });

  if (!business) {
    res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Business not found" } });
    return;
  }

  const owner = await prisma.user.findUnique({
    where: { id: business.ownerId },
    select: { id: true, twoFactorSecret: true },
  });

  if (!owner) {
    res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Owner not found" } });
    return;
  }

  if (!owner.twoFactorSecret) {
    res.status(400).json({ success: false, error: { code: "TWO_FA_NOT_CONFIGURED", message: "This account has not set up 2FA yet" } });
    return;
  }

  await prisma.user.update({
    where: { id: owner.id },
    data: { twoFactorEnabled: false, twoFactorSecret: null },
  });
  // Non-fatal: trusted-device cleanup should not block the reset.
  await prisma.trustedDevice.deleteMany({ where: { userId: owner.id } }).catch(() => {});

  void logAudit({
    actorId: req.user.sub,
    targetId: owner.id,
    action: "TWO_FA_RESET_BY_ADMIN",
    entityType: "registration",
    businessId: business.id,
    metadata: { businessName: business.name },
  });

  res.json({ success: true, data: { twoFactorConfigured: false, twoFactorEnabled: false } });
}));

// ═════════════════════════════════════════════════════════════════════════════
// PLATFORM CONFIG
// ═════════════════════════════════════════════════════════════════════════════

// ── GET /api/v1/internal/config/platform ─────────────────────────────────
internalRouter.get("/config/platform", requireRole("internalAdmin"), asyncHandler(async (req, res) => {
  const config = await prisma.platformConfig.upsert({
    where: { id: "singleton" },
    update: {},
    create: { id: "singleton", twoFaTrustDays: 14 },
  });
  res.json({ success: true, data: config });
}));

// ── PATCH /api/v1/internal/config/platform ───────────────────────────────
const platformConfigSchema = z.object({
  twoFaTrustDays: z.number().int().min(1).max(365),
});

internalRouter.patch("/config/platform", requireRole("internalAdmin"), asyncHandler(async (req, res) => {
  const parsed = platformConfigSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "twoFaTrustDays must be between 1 and 365", details: parsed.error.flatten() },
    });
    return;
  }

  const config = await prisma.platformConfig.upsert({
    where: { id: "singleton" },
    update: { twoFaTrustDays: parsed.data.twoFaTrustDays },
    create: { id: "singleton", twoFaTrustDays: parsed.data.twoFaTrustDays },
  });

  void logAudit({
    actorId: req.user.sub,
    action: "PLATFORM_CONFIG_UPDATED",
    entityType: "system",
    metadata: { twoFaTrustDays: parsed.data.twoFaTrustDays },
  });

  res.json({ success: true, data: config });
}));
