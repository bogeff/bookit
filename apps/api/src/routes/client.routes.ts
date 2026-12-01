import { Router, type IRouter, Request, Response } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { Prisma } from "@bookit/db";
import { asyncHandler } from "../lib/async-handler";
import { authenticate, requireRole } from "../middleware/auth.middleware";
import { tenantGuard } from "../middleware/tenant.middleware";
import { logAudit } from "../services/audit.service";
import {
  mkLocalToUtc,
  formatMKDateISO as mkDateStr,
  formatMKTimeHHMM as mkTimeStr,
  makeServiceSnapshot,
  readServiceSnapshot,
} from "@bookit/utils";
import { getBellNotifications, getUnreadCount, markAsRead, markAllAsRead, checkAndNotifyOnboardingComplete } from "../services/app-notifications.service";
import { sendSms } from "../services/notification.service";
import { slotConflictWhere, customerPhoneStoredSchema } from "../lib/booking-validation";
import { safeFetchText } from "../lib/ssrf";

export const clientRouter: IRouter = Router();

// All client routes require auth + client role + business scope
clientRouter.use(authenticate, requireRole("clientAdmin", "clientManager"), tenantGuard);

// Helper: get businessId from JWT
function biz(req: Request): string {
  return req.user.businessId!;
}

// ═════════════════════════════════════════════════════════════════════════════
// BUSINESS PROFILE
// ═════════════════════════════════════════════════════════════════════════════

// ── GET /api/v1/client/business ─────────────────────────────────────────────
clientRouter.get("/business", asyncHandler(async (req, res) => {
  const business = await prisma.business.findUnique({
    where: { id: biz(req) },
    include: {
      owner: { select: { id: true, firstName: true, lastName: true, email: true, phone: true } },
      balance: true,
      depositConfig: true,
    },
  });

  if (!business) {
    res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Business not found" } });
    return;
  }

  // clientManager cannot see financial data
  if (req.user.role === "clientManager") {
    const { balance, depositConfig, ...safe } = business as Record<string, unknown>;
    res.json({ success: true, data: safe });
    return;
  }

  res.json({ success: true, data: business });
}));

// ── PATCH /api/v1/client/business ───────────────────────────────────────────
// clientAdmin only
const updateBusinessSchema = z.object({
  name: z.string().max(100).optional(),
  description: z.string().max(250).optional(),
  address: z.string().optional(),
  city: z.string().optional(),
  phone: z.string().optional(),
  phone2: z.union([z.string(), z.literal("")]).optional().transform((v) => v || null),
  email: z.union([z.string().email(), z.literal("")]).optional(),
  website: z.string().optional(),
  mapsUrl: z.string().optional(),
  facebook: z.string().optional(),
  instagram: z.string().optional(),
  tiktok: z.string().optional(),
  logoUrl: z.string().optional(),
  slug: z.string().regex(/^[a-z0-9.-]+$/).min(3).max(100).optional(),
  // Booking policy: false (default) = single customer per slot, no overbooking.
  allowDoubleBooking: z.boolean().optional(),
  isOnlineBookingEnabled: z.boolean().optional(),
});

clientRouter.patch("/business", requireRole("clientAdmin"), asyncHandler(async (req, res) => {
  const parsed = updateBusinessSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Invalid body", details: parsed.error.flatten() } });
    return;
  }

  // Check slug uniqueness if being updated
  if (parsed.data.slug) {
    const existing = await prisma.business.findUnique({ where: { slug: parsed.data.slug }, select: { id: true } });
    if (existing && existing.id !== biz(req)) {
      res.status(409).json({ success: false, error: { code: "SLUG_TAKEN", message: "This URL is already in use" } });
      return;
    }
  }

  const { email, ...businessFields } = parsed.data;

  // Update business record
  const updated = await prisma.business.update({
    where: { id: biz(req) },
    data: { ...businessFields, ...(email !== undefined ? { email } : {}) },
  });

  // Keep the owner's login email in sync with the business email
  if (email && email.trim()) {
    await prisma.user.update({
      where: { id: req.user.sub },
      data: { email: email.trim() },
    });
  }

  void logAudit({ actorId: req.user.sub, action: "BUSINESS_PROFILE_UPDATED", entityType: "profile", businessId: biz(req) });
  checkAndNotifyOnboardingComplete(biz(req)).catch(console.error);
  res.json({ success: true, data: updated });
}));

// ── POST /api/v1/client/business/calendar-sync ───────────────────────────────
function parseIcal(text: string): Array<{ date: string; summary: string }> {
  const events: Array<{ date: string; summary: string }> = [];
  const re = /BEGIN:VEVENT([\s\S]*?)END:VEVENT/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    const block = m[1];
    const dateMatch = block.match(/DTSTART(?:;[^:]*)?:([\dT]+)/);
    if (!dateMatch) continue;
    const raw = dateMatch[1].replace(/T.*$/, '');
    if (raw.length < 8) continue;
    const date = `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`;
    const summaryMatch = block.match(/SUMMARY:(.+?)(?:\r?\n)/);
    const summary = summaryMatch ? summaryMatch[1].trim() : '';
    events.push({ date, summary });
  }
  return events;
}

clientRouter.post("/business/calendar-sync", requireRole("clientAdmin"), asyncHandler(async (req, res) => {
  const { icalUrl } = req.body as { icalUrl?: string };
  if (!icalUrl || typeof icalUrl !== 'string') {
    res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "icalUrl is required" } });
    return;
  }

  // SSRF guard: the URL is tenant-supplied, so it must never be allowed to hit
  // internal/loopback/link-local addresses (cloud metadata, localhost admin, …).
  let text: string;
  try {
    text = await safeFetchText(icalUrl, { timeoutMs: 5000, maxBytes: 1024 * 1024 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "BLOCKED_ADDRESS" || msg === "BLOCKED_SCHEME" || msg === "INVALID_URL") {
      res.status(400).json({ success: false, error: { code: "INVALID_URL", message: "Calendar URL is not allowed" } });
      return;
    }
    res.status(502).json({ success: false, error: { code: "SYNC_ERROR", message: "Failed to fetch calendar" } });
    return;
  }

  try {
    const events = parseIcal(text);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const businessId = biz(req);

    // Dedupe within the feed and against existing closures in two batched
    // queries rather than one findFirst per event (was N+1).
    const futureDates = [...new Set(
      events.filter((e) => new Date(e.date) >= today).map((e) => e.date),
    )];
    const summaryByDate = new Map(events.map((e) => [e.date, e.summary]));

    const existing = await prisma.businessClosure.findMany({
      where: { businessId, date: { in: futureDates.map((d) => new Date(d)) } },
      select: { date: true },
    });
    const existingSet = new Set(existing.map((c) => c.date.toISOString().slice(0, 10)));

    const toCreate = futureDates.filter((d) => !existingSet.has(d));
    if (toCreate.length > 0) {
      await prisma.businessClosure.createMany({
        data: toCreate.map((d) => ({
          businessId,
          date: new Date(d),
          reason: summaryByDate.get(d) || null,
        })),
      });
    }

    res.json({ success: true, data: { imported: toCreate.length, total: futureDates.length } });
  } catch {
    res.status(500).json({ success: false, error: { code: "SYNC_ERROR", message: "Failed to sync calendar" } });
  }
}));

// ═════════════════════════════════════════════════════════════════════════════
// SERVICES
// ═════════════════════════════════════════════════════════════════════════════

// ── GET /api/v1/client/services ─────────────────────────────────────────────
clientRouter.get("/services", asyncHandler(async (req, res) => {
  const services = await prisma.service.findMany({
    where: { businessId: biz(req) },
    include: {
      staffServices: {
        include: { staff: { select: { id: true, firstName: true, lastName: true } } },
      },
    },
    orderBy: { sortOrder: "asc" },
  });
  res.json({ success: true, data: services });
}));

// ── PUT /api/v1/client/services/reorder ──────────────────────────────────────
clientRouter.put("/services/reorder", requireRole("clientAdmin"), asyncHandler(async (req, res) => {
  const { ids } = req.body as { ids?: string[] };
  if (!Array.isArray(ids)) {
    res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "ids must be an array" } });
    return;
  }
  const businessId = biz(req);
  await prisma.$transaction(
    ids.map((id, index) =>
      prisma.service.updateMany({ where: { id, businessId }, data: { sortOrder: index } })
    )
  );
  res.json({ success: true, data: null });
}));

// ── POST /api/v1/client/services ────────────────────────────────────────────
const createServiceSchema = z.object({
  name: z.string().min(1).max(200),
  description: z.string().optional(),
  durationMinutes: z.number().int().min(0).max(480).optional(),
  customSlots: z.array(z.string().min(1).max(100)).nullable().optional(),
  price: z.number().min(0),
  staffIds: z.array(z.string()).optional(),
  noShowDeposit: z.boolean().optional(),
  depositType: z.enum(['fixed', 'percentage']).nullable().optional(),
  depositValue: z.number().min(0).nullable().optional(),
});

clientRouter.post("/services", requireRole("clientAdmin"), asyncHandler(async (req, res) => {
  const parsed = createServiceSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Invalid body", details: parsed.error.flatten() } });
    return;
  }

  const lastService = await prisma.service.findFirst({
    where: { businessId: biz(req) },
    orderBy: { sortOrder: "desc" },
    select: { sortOrder: true },
  });
  const nextSortOrder = (lastService?.sortOrder ?? -1) + 1;

  const service = await prisma.service.create({
    data: {
      businessId: biz(req),
      name: parsed.data.name,
      description: parsed.data.description ?? null,
      durationMinutes: parsed.data.durationMinutes ?? 0,
      customSlots: parsed.data.customSlots ?? null,
      price: parsed.data.price,
      sortOrder: nextSortOrder,
      noShowDeposit: parsed.data.noShowDeposit ?? false,
      depositType: parsed.data.depositType ?? null,
      depositValue: parsed.data.depositValue ?? null,
    },
  });

  // Enroll staff: use provided staffIds or auto-enroll all active staff
  const staffToEnroll = parsed.data.staffIds
    ? parsed.data.staffIds
    : (await prisma.staffMember.findMany({ where: { businessId: biz(req), isActive: true }, select: { id: true } })).map((s) => s.id);

  if (staffToEnroll.length > 0) {
    await prisma.staffService.createMany({
      data: staffToEnroll.map((staffId) => ({ staffId, serviceId: service.id })),
      skipDuplicates: true,
    });
  }

  void logAudit({ actorId: req.user.sub, action: "SERVICE_CREATED", entityType: "service", businessId: biz(req), metadata: { serviceName: service.name } });
  checkAndNotifyOnboardingComplete(biz(req)).catch(console.error);
  res.status(201).json({ success: true, data: service });
}));

// ── GET /api/v1/client/services/:id ─────────────────────────────────────────
clientRouter.get("/services/:id", asyncHandler(async (req, res) => {
  const service = await prisma.service.findFirst({
    where: { id: req.params.id as string, businessId: biz(req) },
  });

  if (!service) {
    res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Service not found" } });
    return;
  }

  res.json({ success: true, data: service });
}));

// ── PATCH /api/v1/client/services/:id ───────────────────────────────────────
const updateServiceSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  description: z.string().optional(),
  durationMinutes: z.number().int().min(0).max(480).optional(),
  customSlots: z.array(z.string().min(1).max(100)).nullable().optional(),
  price: z.number().min(0).optional(),
  isActive: z.boolean().optional(),
  staffIds: z.array(z.string()).optional(),
  noShowDeposit: z.boolean().optional(),
  depositType: z.enum(['fixed', 'percentage']).nullable().optional(),
  depositValue: z.number().min(0).nullable().optional(),
});

clientRouter.patch("/services/:id", requireRole("clientAdmin"), asyncHandler(async (req, res) => {
  const parsed = updateServiceSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Invalid body", details: parsed.error.flatten() } });
    return;
  }

  const existing = await prisma.service.findFirst({
    where: { id: req.params.id as string, businessId: biz(req) },
  });
  if (!existing) {
    res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Service not found" } });
    return;
  }

  const { staffIds, ...serviceData } = parsed.data;

  const updated = await prisma.service.update({
    where: { id: existing.id },
    data: serviceData,
  });

  if (staffIds !== undefined) {
    await prisma.staffService.deleteMany({ where: { serviceId: existing.id } });
    if (staffIds.length > 0) {
      await prisma.staffService.createMany({
        data: staffIds.map((staffId) => ({ staffId, serviceId: existing.id })),
        skipDuplicates: true,
      });
    }
  }

  void logAudit({ actorId: req.user.sub, action: "SERVICE_UPDATED", entityType: "service", businessId: biz(req), metadata: { serviceId: existing.id, serviceName: updated.name } });
  res.json({ success: true, data: updated });
}));

// ── DELETE /api/v1/client/services/:id ──────────────────────────────────────
clientRouter.delete("/services/:id", requireRole("clientAdmin"), asyncHandler(async (req, res) => {
  const existing = await prisma.service.findFirst({
    where: { id: req.params.id as string, businessId: biz(req) },
  });
  if (!existing) {
    res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Service not found" } });
    return;
  }

  await prisma.service.update({ where: { id: existing.id }, data: { isActive: false } });
  void logAudit({ actorId: req.user.sub, action: "SERVICE_DELETED", entityType: "service", businessId: biz(req), metadata: { serviceId: existing.id, serviceName: existing.name } });
  res.json({ success: true, data: null });
}));

// ═════════════════════════════════════════════════════════════════════════════
// STAFF
// ═════════════════════════════════════════════════════════════════════════════

// ── GET /api/v1/client/staff ────────────────────────────────────────────────
clientRouter.get("/staff", asyncHandler(async (req, res) => {
  const staff = await prisma.staffMember.findMany({
    where: { businessId: biz(req) },
    include: {
      scheduleOverrides: true,
      staffServices: { select: { serviceId: true } },
      _count: { select: { bookings: { where: { status: { not: "cancelled" } } } } },
    },
    orderBy: { firstName: "asc" },
  });
  res.json({ success: true, data: staff });
}));

// ── POST /api/v1/client/staff ───────────────────────────────────────────────
const createStaffSchema = z.object({
  firstName: z.string().min(1).max(100),
  lastName: z.string().min(1).max(100),
  phone: z.string().optional(),
  userId: z.string().uuid().optional(),
  showOnPublicProfile: z.boolean().optional(),
  serviceIds: z.array(z.string().uuid()).optional(),
});

clientRouter.post("/staff", requireRole("clientAdmin"), asyncHandler(async (req, res) => {
  const parsed = createStaffSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Invalid body", details: parsed.error.flatten() } });
    return;
  }

  const { serviceIds, ...staffData } = parsed.data;

  const member = await prisma.staffMember.create({
    data: {
      businessId: biz(req),
      firstName: staffData.firstName,
      lastName: staffData.lastName,
      phone: staffData.phone ?? null,
      userId: staffData.userId ?? null,
      showOnPublicProfile: staffData.showOnPublicProfile ?? true,
    },
  });

  if (serviceIds && serviceIds.length > 0) {
    await prisma.staffService.createMany({
      data: serviceIds.map((serviceId) => ({ staffId: member.id, serviceId })),
      skipDuplicates: true,
    });
  }

  void logAudit({ actorId: req.user.sub, action: "STAFF_CREATED", entityType: "staff", businessId: biz(req), metadata: { staffName: `${member.firstName} ${member.lastName}` } });
  checkAndNotifyOnboardingComplete(biz(req)).catch(console.error);
  res.status(201).json({ success: true, data: member });
}));

// ── GET /api/v1/client/staff/:id ────────────────────────────────────────────
clientRouter.get("/staff/:id", asyncHandler(async (req, res) => {
  const member = await prisma.staffMember.findFirst({
    where: { id: req.params.id as string, businessId: biz(req) },
    include: { scheduleOverrides: true },
  });

  if (!member) {
    res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Staff member not found" } });
    return;
  }

  res.json({ success: true, data: member });
}));

// ── PATCH /api/v1/client/staff/:id ──────────────────────────────────────────
const updateStaffSchema = z.object({
  firstName: z.string().min(1).max(100).optional(),
  lastName: z.string().min(1).max(100).optional(),
  phone: z.string().optional(),
  isActive: z.boolean().optional(),
  photoUrl: z.string().optional(),
  showOnPublicProfile: z.boolean().optional(),
  serviceIds: z.array(z.string().uuid()).optional(),
});

clientRouter.patch("/staff/:id", requireRole("clientAdmin"), asyncHandler(async (req, res) => {
  const parsed = updateStaffSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Invalid body", details: parsed.error.flatten() } });
    return;
  }

  const existing = await prisma.staffMember.findFirst({
    where: { id: req.params.id as string, businessId: biz(req) },
  });
  if (!existing) {
    res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Staff member not found" } });
    return;
  }

  const { serviceIds, ...staffData } = parsed.data;

  const updated = await prisma.staffMember.update({
    where: { id: existing.id },
    data: staffData,
  });

  if (serviceIds !== undefined) {
    await prisma.staffService.deleteMany({ where: { staffId: existing.id } });
    if (serviceIds.length > 0) {
      await prisma.staffService.createMany({
        data: serviceIds.map((serviceId) => ({ staffId: existing.id, serviceId })),
        skipDuplicates: true,
      });
    }
  }

  void logAudit({ actorId: req.user.sub, action: "STAFF_UPDATED", entityType: "staff", businessId: biz(req), metadata: { staffId: existing.id, staffName: `${updated.firstName} ${updated.lastName}` } });
  res.json({ success: true, data: updated });
}));

// ── DELETE /api/v1/client/staff/:id ─────────────────────────────────────────
clientRouter.delete("/staff/:id", requireRole("clientAdmin"), asyncHandler(async (req, res) => {
  const existing = await prisma.staffMember.findFirst({
    where: { id: req.params.id as string, businessId: biz(req) },
  });
  if (!existing) {
    res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Staff member not found" } });
    return;
  }

  await prisma.staffMember.update({ where: { id: existing.id }, data: { isActive: false } });
  void logAudit({ actorId: req.user.sub, action: "STAFF_DELETED", entityType: "staff", businessId: biz(req), metadata: { staffId: existing.id, staffName: `${existing.firstName} ${existing.lastName}` } });
  res.json({ success: true, data: null });
}));

// ── GET /api/v1/client/staff/:id/schedule ───────────────────────────────────
clientRouter.get("/staff/:id/schedule", asyncHandler(async (req, res) => {
  const member = await prisma.staffMember.findFirst({
    where: { id: req.params.id as string, businessId: biz(req) },
    select: { id: true },
  });
  if (!member) {
    res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Staff member not found" } });
    return;
  }

  const overrides = await prisma.staffScheduleOverride.findMany({
    where: { staffId: member.id },
    orderBy: { date: "asc" },
  });

  res.json({ success: true, data: overrides });
}));

// ── PUT /api/v1/client/staff/:id/schedule ───────────────────────────────────
// Replace schedule overrides for a staff member.
const scheduleOverrideSchema = z.array(
  z.object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), // "YYYY-MM-DD"
    openTime: z.string().regex(/^\d{2}:\d{2}$/).nullable(), // null = day off
    closeTime: z.string().regex(/^\d{2}:\d{2}$/).nullable(),
  })
);

clientRouter.put("/staff/:id/schedule", requireRole("clientAdmin"), asyncHandler(async (req, res) => {
  const parsed = scheduleOverrideSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Invalid body", details: parsed.error.flatten() } });
    return;
  }

  const member = await prisma.staffMember.findFirst({
    where: { id: req.params.id as string, businessId: biz(req) },
    select: { id: true },
  });
  if (!member) {
    res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Staff member not found" } });
    return;
  }

  // Delete existing overrides and replace
  await prisma.$transaction(async (tx) => {
    await tx.staffScheduleOverride.deleteMany({ where: { staffId: member.id } });
    if (parsed.data.length > 0) {
      await tx.staffScheduleOverride.createMany({
        data: parsed.data.map((o) => ({
          staffId: member.id,
          date: new Date(o.date),
          openTime: o.openTime,
          closeTime: o.closeTime,
        })),
      });
    }
  });

  const overrides = await prisma.staffScheduleOverride.findMany({
    where: { staffId: member.id },
    orderBy: { date: "asc" },
  });

  void logAudit({ actorId: req.user.sub, action: "STAFF_SCHEDULE_UPDATED", entityType: "staff", businessId: biz(req), metadata: { staffId: member.id } });
  res.json({ success: true, data: overrides });
}));

// ═════════════════════════════════════════════════════════════════════════════
// BUSINESS HOURS
// ═════════════════════════════════════════════════════════════════════════════

// ── GET /api/v1/client/business/hours ───────────────────────────────────────
clientRouter.get("/business/hours", asyncHandler(async (req, res) => {
  const hours = await prisma.businessHours.findMany({
    where: { businessId: biz(req) },
    orderBy: { dayOfWeek: "asc" },
  });

  const breaks = await prisma.businessBreak.findMany({
    where: { businessId: biz(req) },
  });

  res.json({ success: true, data: { hours, breaks } });
}));

// ── PUT /api/v1/client/business/hours ───────────────────────────────────────
// Replace all business hours and breaks.
const dayOfWeekEnum = z.enum(["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"]);

const setHoursSchema = z.object({
  hours: z.array(
    z.object({
      dayOfWeek: dayOfWeekEnum,
      openTime: z.string().regex(/^\d{2}:\d{2}$/),
      closeTime: z.string().regex(/^\d{2}:\d{2}$/),
    })
  ),
  breaks: z.array(
    z.object({
      startTime: z.string().regex(/^\d{2}:\d{2}$/),
      endTime: z.string().regex(/^\d{2}:\d{2}$/),
      label: z.string().optional(),
    })
  ).optional(),
});

clientRouter.put("/business/hours", requireRole("clientAdmin"), asyncHandler(async (req, res) => {
  const parsed = setHoursSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Invalid body", details: parsed.error.flatten() } });
    return;
  }

  const businessId = biz(req);

  await prisma.$transaction(async (tx) => {
    await tx.businessHours.deleteMany({ where: { businessId } });
    await tx.businessBreak.deleteMany({ where: { businessId } });

    if (parsed.data.hours.length > 0) {
      await tx.businessHours.createMany({
        data: parsed.data.hours.map((h) => ({
          businessId,
          dayOfWeek: h.dayOfWeek,
          openTime: h.openTime,
          closeTime: h.closeTime,
        })),
      });
    }

    if (parsed.data.breaks && parsed.data.breaks.length > 0) {
      await tx.businessBreak.createMany({
        data: parsed.data.breaks.map((b) => ({
          businessId,
          startTime: b.startTime,
          endTime: b.endTime,
          label: b.label ?? null,
        })),
      });
    }
  });

  const hours = await prisma.businessHours.findMany({
    where: { businessId },
    orderBy: { dayOfWeek: "asc" },
  });
  const breaks = await prisma.businessBreak.findMany({ where: { businessId } });

  void logAudit({ actorId: req.user.sub, action: "BUSINESS_HOURS_UPDATED", entityType: "availability", businessId });
  checkAndNotifyOnboardingComplete(businessId).catch(console.error);
  res.json({ success: true, data: { hours, breaks } });
}));

// ═════════════════════════════════════════════════════════════════════════════
// DEPOSIT CONFIG
// ═════════════════════════════════════════════════════════════════════════════

// ── GET /api/v1/client/business/deposit ─────────────────────────────────────
clientRouter.get("/business/deposit", requireRole("clientAdmin"), asyncHandler(async (req, res) => {
  const config = await prisma.depositConfig.findUnique({
    where: { businessId: biz(req) },
  });
  res.json({ success: true, data: config });
}));

// ── PUT /api/v1/client/business/deposit ─────────────────────────────────────
const depositConfigSchema = z.object({
  mode: z.enum(["fixed", "percentage"]),
  amount: z.number().min(0),
  deadlineHours: z.number().int().min(1).max(168),
  isActive: z.boolean(),
});

clientRouter.put("/business/deposit", requireRole("clientAdmin"), asyncHandler(async (req, res) => {
  const parsed = depositConfigSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Invalid body", details: parsed.error.flatten() } });
    return;
  }

  const businessId = biz(req);

  // Validate percentage mode: amount must be 0-100
  if (parsed.data.mode === "percentage" && (parsed.data.amount < 0 || parsed.data.amount > 100)) {
    res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Percentage must be between 0 and 100" } });
    return;
  }

  const config = await prisma.depositConfig.upsert({
    where: { businessId },
    update: {
      mode: parsed.data.mode,
      amount: parsed.data.amount,
      deadlineHours: parsed.data.deadlineHours,
      isActive: parsed.data.isActive,
    },
    create: {
      businessId,
      mode: parsed.data.mode,
      amount: parsed.data.amount,
      deadlineHours: parsed.data.deadlineHours,
      isActive: parsed.data.isActive,
    },
  });

  void logAudit({ actorId: req.user.sub, action: "DEPOSIT_CONFIG_UPDATED", entityType: "deposit", businessId });
  res.json({ success: true, data: config });
}));

// ═════════════════════════════════════════════════════════════════════════════
// APPOINTMENTS (staff-side view of bookings)
// ═════════════════════════════════════════════════════════════════════════════

// ── GET /api/v1/client/appointments ─────────────────────────────────────────
clientRouter.get("/appointments", asyncHandler(async (req, res) => {
  const showPast = req.query.showPast === "true";
  const now = new Date();
  const bookings = await prisma.booking.findMany({
    where: {
      businessId: biz(req),
      ...(!showPast ? { startTime: { gte: now }, status: { not: "cancelled" } } : {}),
    },
    include: {
      service: { select: { id: true, name: true, durationMinutes: true } },
      staff: { select: { id: true, firstName: true, lastName: true } },
      payment: { select: { amount: true, status: true } },
    },
    orderBy: { startTime: "asc" },
  });
  res.json({ success: true, data: bookings });
}));

// ── POST /api/v1/client/appointments — manual add, OTP bypassed ──────────────
const createAppointmentSchema = z.object({
  customerName: z.string().min(1).max(200),
  customerPhone: customerPhoneStoredSchema,
  serviceId: z.string().uuid(),
  staffId: z.string().uuid().optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^\d{2}:\d{2}$/),
  notes: z.string().optional(),
  recurringGroupId: z.string().optional(),
});

clientRouter.post("/appointments", asyncHandler(async (req, res) => {
  const parsed = createAppointmentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Invalid body", details: parsed.error.flatten() } });
    return;
  }
  const businessId = biz(req);
  const { customerName, customerPhone, serviceId, staffId, date, time, notes, recurringGroupId } = parsed.data;

  const service = await prisma.service.findFirst({ where: { id: serviceId, businessId, isActive: true } });
  if (!service) {
    res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Service not found" } });
    return;
  }

  let resolvedStaffId = staffId;
  if (!resolvedStaffId) {
    const first = await prisma.staffMember.findFirst({ where: { businessId, isActive: true }, orderBy: { createdAt: "asc" } });
    if (!first) {
      res.status(400).json({ success: false, error: { code: "NO_STAFF", message: "No active staff found" } });
      return;
    }
    resolvedStaffId = first.id;
  } else {
    const staff = await prisma.staffMember.findFirst({ where: { id: resolvedStaffId, businessId } });
    if (!staff) {
      res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Staff not found" } });
      return;
    }
  }

  const startTime = mkLocalToUtc(date, time);
  const endTime = new Date(startTime.getTime() + service.durationMinutes * 60_000);
  const finalStaffId = resolvedStaffId; // narrowed to string above — keep it for the closure

  // Unless this business has opted into double-booking, staff-side manual add is
  // held to the same no-overlap rule as public booking: check + create atomically
  // so two concurrent adds can't both slip into the same slot.
  const business = await prisma.business.findUnique({
    where: { id: businessId },
    select: { allowDoubleBooking: true },
  });

  let booking;
  try {
    booking = await prisma.$transaction(async (tx) => {
      if (!business?.allowDoubleBooking) {
        const conflict = await tx.booking.findFirst({
          where: slotConflictWhere(finalStaffId, startTime, endTime),
        });
        if (conflict) throw new Error("SLOT_CONFLICT");
      }
      return tx.booking.create({
        data: {
          businessId,
          staffId: finalStaffId,
          serviceId,
          customerName,
          customerPhone,
          startTime,
          endTime,
          status: "confirmed",
          serviceSnapshot: makeServiceSnapshot(service) as unknown as Prisma.InputJsonValue,
          notes: notes ?? null,
          recurringGroupId: recurringGroupId ?? null,
        },
      });
    });
  } catch (err) {
    if (err instanceof Error && err.message === "SLOT_CONFLICT") {
      res.status(409).json({ success: false, error: { code: "SLOT_CONFLICT", message: "This time slot is already booked" } });
      return;
    }
    throw err;
  }

  void logAudit({ actorId: req.user.sub, action: "BOOKING_CREATED_MANUAL", entityType: "booking", businessId, metadata: { customerName, customerPhone } });
  checkAndNotifyOnboardingComplete(businessId).catch(console.error);
  res.status(201).json({ success: true, data: booking });
}));

// ── PATCH /api/v1/client/appointments/:id ───────────────────────────────────
const updateAppointmentSchema = z.object({
  customerName: z.string().min(1).max(200).optional(),
  customerPhone: customerPhoneStoredSchema.optional(),
  serviceId: z.string().uuid().optional(),
  staffId: z.string().uuid().optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  time: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  durationMinutes: z.number().int().min(15).max(480).optional(),
  notes: z.string().nullable().optional(),
  status: z.literal("cancelled").optional(),
  sendSmsNotification: z.boolean().optional(),
  smsMessage: z.string().optional(),
});

clientRouter.patch("/appointments/:id", asyncHandler(async (req, res) => {
  const parsed = updateAppointmentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Invalid body", details: parsed.error.flatten() } });
    return;
  }
  const existing = await prisma.booking.findFirst({
    where: { id: req.params.id as string, businessId: biz(req), status: { not: "cancelled" } },
  });
  if (!existing) {
    res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Appointment not found" } });
    return;
  }
  const { date, time, durationMinutes, serviceId, notes, customerName, customerPhone, staffId, status, sendSmsNotification, smsMessage } = parsed.data;

  // ── Cancellation path ────────────────────────────────────────────────────
  if (status === "cancelled") {
    const initiator = sendSmsNotification ? "business" : "customer";
    const cancelled = await prisma.booking.update({
      where: { id: existing.id },
      data: { status: "cancelled", cancelledAt: new Date(), cancellationInitiator: initiator, penaltyAmount: 0 },
      include: { business: { select: { name: true } } },
    });
    void logAudit({ actorId: req.user.sub, action: "BOOKING_CANCELLED", entityType: "booking", businessId: biz(req), metadata: { bookingId: existing.id, initiator } });
    if (sendSmsNotification && existing.customerPhone) {
      const serviceName = readServiceSnapshot(existing.serviceSnapshot).name;
      const dateFmt = new Intl.DateTimeFormat("mk-MK", { day: "numeric", month: "long", timeZone: "Europe/Skopje" });
      const dateStr = dateFmt.format(existing.startTime);
      const biz2 = cancelled.business as { name: string } | null;
      const bizName = biz2?.name ?? "";
      void sendSms(existing.customerPhone, "BOOKING_CANCELLED_BY_BUSINESS", { serviceName, date: dateStr, businessName: bizName });
    }
    res.json({ success: true, data: cancelled });
    return;
  }

  // ── Field-update path ────────────────────────────────────────────────────
  const snap = readServiceSnapshot(existing.serviceSnapshot);
  let startTime = existing.startTime;
  let endTime = existing.endTime;
  let resolvedServiceId = existing.serviceId;
  let serviceSnapshot = snap;

  if (serviceId && serviceId !== existing.serviceId) {
    const svc = await prisma.service.findFirst({ where: { id: serviceId, businessId: biz(req), isActive: true } });
    if (!svc) {
      res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Service not found" } });
      return;
    }
    resolvedServiceId = serviceId;
    serviceSnapshot = makeServiceSnapshot(svc);
    const ds = date ?? mkDateStr(existing.startTime);
    const ts = time ?? mkTimeStr(existing.startTime);
    startTime = mkLocalToUtc(ds, ts);
    endTime = new Date(startTime.getTime() + svc.durationMinutes * 60_000);
    // An explicit duration override still wins over the service's own length.
    if (durationMinutes !== undefined) {
      serviceSnapshot = { ...serviceSnapshot, durationMinutes };
      endTime = new Date(startTime.getTime() + durationMinutes * 60_000);
    }
  } else if (date || time || durationMinutes !== undefined) {
    const dur = durationMinutes ?? snap.durationMinutes ?? 30;
    const ds = date ?? mkDateStr(existing.startTime);
    const ts = time ?? mkTimeStr(existing.startTime);
    startTime = mkLocalToUtc(ds, ts);
    endTime = new Date(startTime.getTime() + dur * 60_000);
    // Keep the snapshot's duration in step with the window it describes —
    // otherwise the appointment renders at its old length. → DISC-12
    if (durationMinutes !== undefined) {
      serviceSnapshot = { ...serviceSnapshot, durationMinutes };
    }
  }

  // A reschedule (changed staff or time window) re-occupies a slot, so it's held
  // to the same no-overlap rule as a fresh booking — unless this business has
  // opted into double-booking. Pure field edits (name, phone, notes) don't move
  // the slot and skip the check, so an already-overlapping booking stays
  // editable. The booking excludes itself from the conflict search.
  const effectiveStaffId = staffId ?? existing.staffId;
  // The start instant is the only part of the window the customer is told
  // about, so it alone decides whether they hear from us (→ FEAT-30). A staff
  // reassignment or a duration tweak still re-checks the slot below, but would
  // render a message identical to the one they already have.
  const timeMoved = startTime.getTime() !== existing.startTime.getTime();
  const slotChanged =
    effectiveStaffId !== existing.staffId ||
    timeMoved ||
    endTime.getTime() !== existing.endTime.getTime();

  let updated;
  try {
    updated = await prisma.$transaction(async (tx) => {
      if (slotChanged) {
        const business = await tx.business.findUnique({
          where: { id: biz(req) },
          select: { allowDoubleBooking: true },
        });
        if (!business?.allowDoubleBooking) {
          const conflict = await tx.booking.findFirst({
            where: slotConflictWhere(effectiveStaffId, startTime, endTime, existing.id),
          });
          if (conflict) throw new Error("SLOT_CONFLICT");
        }
      }
      return tx.booking.update({
        where: { id: existing.id },
        data: {
          ...(customerName !== undefined && { customerName }),
          ...(customerPhone !== undefined && { customerPhone }),
          ...(staffId !== undefined && { staffId }),
          serviceId: resolvedServiceId,
          serviceSnapshot: serviceSnapshot as unknown as Prisma.InputJsonValue,
          startTime,
          endTime,
          ...(notes !== undefined && { notes }),
        },
      });
    });
  } catch (err) {
    if (err instanceof Error && err.message === "SLOT_CONFLICT") {
      res.status(409).json({ success: false, error: { code: "SLOT_CONFLICT", message: "This time slot is already booked" } });
      return;
    }
    throw err;
  }
  void logAudit({ actorId: req.user.sub, action: "BOOKING_UPDATED", entityType: "booking", businessId: biz(req), metadata: { bookingId: existing.id } });

  // Until FEAT-30 a rescheduled customer was never told. Same opt-in flag the
  // cancellation branch above uses, same fire-and-forget send: the edit has
  // already been committed and a dead gateway must not undo it.
  if (timeMoved && sendSmsNotification && existing.customerPhone) {
    const business = await prisma.business.findUnique({ where: { id: biz(req) }, select: { name: true } });
    const dateFmt = new Intl.DateTimeFormat("mk-MK", { day: "numeric", month: "long", timeZone: "Europe/Skopje" });
    const timeFmt = new Intl.DateTimeFormat("mk-MK", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Europe/Skopje" });
    void sendSms(existing.customerPhone, "BOOKING_RESCHEDULED", {
      serviceName: serviceSnapshot.name,
      date: dateFmt.format(startTime),
      time: timeFmt.format(startTime),
      businessName: business?.name ?? "",
    });
  }

  res.json({ success: true, data: updated });
}));

// ── DELETE /api/v1/client/appointments/:id — cancel without fees ─────────────
clientRouter.delete("/appointments/:id", asyncHandler(async (req, res) => {
  const existing = await prisma.booking.findFirst({
    where: { id: req.params.id as string, businessId: biz(req), status: { not: "cancelled" } },
  });
  if (!existing) {
    res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Appointment not found" } });
    return;
  }
  await prisma.booking.update({
    where: { id: existing.id },
    data: { status: "cancelled", cancelledAt: new Date(), cancellationInitiator: "business", penaltyAmount: 0 },
  });
  void logAudit({ actorId: req.user.sub, action: "BOOKING_CANCELLED", entityType: "booking", businessId: biz(req), metadata: { bookingId: existing.id, customerName: existing.customerName } });
  res.json({ success: true, data: null });
}));

// ═════════════════════════════════════════════════════════════════════════════
// BUSINESS CLOSURES (blocked dates)
// ═════════════════════════════════════════════════════════════════════════════

// ── GET /api/v1/client/business/closures ────────────────────────────────────
clientRouter.get("/business/closures", asyncHandler(async (req, res) => {
  const closures = await prisma.businessClosure.findMany({
    where: { businessId: biz(req) },
    orderBy: { date: "asc" },
  });
  res.json({ success: true, data: closures });
}));

// ── POST /api/v1/client/business/closures ───────────────────────────────────
const createClosureSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  reason: z.string().optional(),
});

clientRouter.post("/business/closures", requireRole("clientAdmin"), asyncHandler(async (req, res) => {
  const parsed = createClosureSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Invalid body", details: parsed.error.flatten() } });
    return;
  }
  const { date, endDate, reason } = parsed.data;
  const closure = await prisma.businessClosure.create({
    data: {
      businessId: biz(req),
      date: mkLocalToUtc(date, "00:00"),
      endDate: endDate ? mkLocalToUtc(endDate, "00:00") : null,
      reason: reason ?? null,
    },
  });
  void logAudit({ actorId: req.user.sub, action: "CLOSURE_ADDED", entityType: "availability", businessId: biz(req), metadata: { date, endDate } });
  res.status(201).json({ success: true, data: closure });
}));

// ── DELETE /api/v1/client/business/closures/:id ─────────────────────────────
clientRouter.delete("/business/closures/:id", requireRole("clientAdmin"), asyncHandler(async (req, res) => {
  const existing = await prisma.businessClosure.findFirst({
    where: { id: req.params.id as string, businessId: biz(req) },
  });
  if (!existing) {
    res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Closure not found" } });
    return;
  }
  await prisma.businessClosure.delete({ where: { id: existing.id } });
  void logAudit({ actorId: req.user.sub, action: "CLOSURE_REMOVED", entityType: "availability", businessId: biz(req), metadata: { date: existing.date } });
  res.json({ success: true, data: null });
}));

// ═════════════════════════════════════════════════════════════════════════════
// ANALYTICS
// ═════════════════════════════════════════════════════════════════════════════

// ── GET /api/v1/client/analytics?period=month|year|all ──────────────────────
// clientAdmin only — clientManager has no financial access
clientRouter.get("/analytics", requireRole("clientAdmin"), asyncHandler(async (req, res) => {
  const period = (["month", "year", "all"].includes(req.query.period as string)
    ? req.query.period
    : "month") as "month" | "year" | "all";

  const businessId = biz(req);

  // Fetch ALL bookings (including cancelled) for rates + upcoming
  const allBookings = await prisma.booking.findMany({
    where: { businessId },
    include: {
      payment: true,
      staff: { select: { id: true, firstName: true, lastName: true, photoUrl: true } },
    },
    orderBy: { startTime: "asc" },
  });

  // Non-cancelled subset for revenue stats
  const bookings = allBookings.filter(b => b.status !== "cancelled");

  // Timezone helpers (Europe/Skopje)
  const mkFmt     = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Skopje", year: "numeric", month: "2-digit", day: "2-digit" });
  const mkDateOf  = (d: Date) => mkFmt.format(d);              // "2026-04-28"
  const mkMonthOf = (d: Date) => mkDateOf(d).substring(0, 7); // "2026-04"
  const mkYearOf  = (d: Date) => mkDateOf(d).substring(0, 4); // "2026"

  // Safe numeric helpers — guards against stored strings causing concatenation bugs
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const getEarnings = (b: any): number => readServiceSnapshot(b.serviceSnapshot).price;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const getDeposit = (b: any): number => {
    const p = b.payment;
    if (p && p.type === "deposit" && p.status === "completed") {
      const n = typeof p.amount?.toNumber === "function" ? p.amount.toNumber() : Number(p.amount);
      return Number.isFinite(n) ? n : 0;
    }
    return 0;
  };

  const sumStats = (arr: typeof bookings) => {
    const count    = arr.length;
    const earnings = arr.reduce((s: number, b) => s + getEarnings(b), 0);
    const deposits = arr.reduce((s: number, b) => s + getDeposit(b), 0);
    const avgValue = count > 0 ? Math.round(earnings / count) : 0;
    return { count, earnings, deposits, avgValue };
  };

  // Current MK date parts
  const now        = new Date();
  const todayMk    = mkDateOf(now);
  const monthMk    = mkMonthOf(now);
  const yearMk     = mkYearOf(now);
  const todayYear  = Number(yearMk);
  const todayMonth = Number(monthMk.split("-")[1]);

  // Previous period date parts (for trend comparison)
  const yesterdayDate  = new Date(now.getTime() - 86_400_000);
  const yesterdayMk    = mkDateOf(yesterdayDate);
  const prevMonthDate  = new Date(todayYear, todayMonth - 2, 1); // month is 0-indexed
  const prevMonthMk    = mkMonthOf(prevMonthDate);
  const prevYearMk     = String(todayYear - 1);

  const stats = {
    today: sumStats(bookings.filter(b => mkDateOf(new Date(b.startTime))  === todayMk)),
    month: sumStats(bookings.filter(b => mkMonthOf(new Date(b.startTime)) === monthMk)),
    year:  sumStats(bookings.filter(b => mkYearOf(new Date(b.startTime))  === yearMk)),
  };

  // Previous period stats (for trend badges)
  const prevStats = {
    yesterday:  sumStats(bookings.filter(b => mkDateOf(new Date(b.startTime))  === yesterdayMk)),
    lastMonth:  sumStats(bookings.filter(b => mkMonthOf(new Date(b.startTime)) === prevMonthMk)),
    lastYear:   sumStats(bookings.filter(b => mkYearOf(new Date(b.startTime))  === prevYearMk)),
  };

  // % change helper — returns null when previous is zero (avoid ÷0)
  const pct = (curr: number, prev: number): number | null =>
    prev === 0 ? null : Math.round(((curr - prev) / prev) * 100);

  const trends = {
    todayVsYesterday:      pct(stats.today.count,    prevStats.yesterday.count),
    monthCountVsLast:      pct(stats.month.count,    prevStats.lastMonth.count),
    monthEarningsVsLast:   pct(stats.month.earnings, prevStats.lastMonth.earnings),
    yearCountVsLast:       pct(stats.year.count,     prevStats.lastYear.count),
    yearEarningsVsLast:    pct(stats.year.earnings,  prevStats.lastYear.earnings),
  };

  // Today's full schedule — all today's bookings sorted by start time
  const todaySchedule = bookings
    .filter(b => mkDateOf(new Date(b.startTime)) === todayMk)
    .map(b => {
      const snap = readServiceSnapshot(b.serviceSnapshot);
      return {
        id:             b.id,
        customerName:   b.customerName,
        startTime:      b.startTime.toISOString(),
        endTime:        b.endTime.toISOString(),
        serviceName:    snap.name,
        staffFirstName: b.staff?.firstName ?? "",
        staffLastName:  b.staff?.lastName  ?? "",
        staffPhotoUrl:  b.staff?.photoUrl  ?? null,
        status:         b.status,
      };
    });

  // Upcoming 7 days (tomorrow → +7) — counts from non-cancelled bookings
  const MK_DAY_FMT = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Skopje", weekday: "short" });
  const MK_NUM_FMT = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Skopje", day: "numeric" });
  const MK_MON_FMT = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Skopje", month: "short" });

  const upcomingDays = Array.from({ length: 7 }, (_, i) => {
    const d       = new Date(now);
    d.setDate(d.getDate() + i + 1);
    const dateStr = mkDateOf(d);
    const count   = bookings.filter(b => mkDateOf(new Date(b.startTime)) === dateStr).length;
    return {
      date:    dateStr,
      dayName: MK_DAY_FMT.format(d),  // "Mon"
      dayNum:  MK_NUM_FMT.format(d),  // "29"
      month:   MK_MON_FMT.format(d),  // "Apr"
      count,
    };
  });

  // Top 5 services by all-time revenue
  const svcMap = new Map<string, { count: number; revenue: number }>();
  for (const b of bookings) {
    const snap = readServiceSnapshot(b.serviceSnapshot);
    const name  = snap.name || "Unknown";
    const cur   = svcMap.get(name) ?? { count: 0, revenue: 0 };
    cur.count++;
    cur.revenue += snap.price;
    svcMap.set(name, cur);
  }
  const totalSvcRevenue = [...svcMap.values()].reduce((s, v) => s + v.revenue, 0);
  const topServices = [...svcMap.entries()]
    .sort(([, a], [, b]) => b.revenue - a.revenue)
    .slice(0, 5)
    .map(([name, v]) => ({
      name,
      count:      v.count,
      revenue:    v.revenue,
      percentage: totalSvcRevenue > 0 ? Math.round((v.revenue / totalSvcRevenue) * 100) : 0,
    }));

  // Global metrics
  const totalAllTime      = allBookings.length;
  const cancelledCount    = allBookings.filter(b => b.status === "cancelled").length;
  const completedCount    = allBookings.filter(b => b.status === "completed" || (b.status === "confirmed" && new Date(b.startTime) < now)).length;
  const cancellationRate  = totalAllTime > 0 ? Math.round((cancelledCount / totalAllTime) * 100) : 0;
  const completionRate    = totalAllTime > 0 ? Math.round((completedCount / totalAllTime) * 100) : 0;

  const metrics = { totalAllTime, cancelledCount, completedCount, cancellationRate, completionRate };

  // Build chart data
  let chart: Array<{ label: string; earnings: number; deposits: number; count: number }> = [];

  if (period === "month") {
    const daysInMonth = new Date(todayYear, todayMonth, 0).getDate();
    chart = Array.from({ length: daysInMonth }, (_, i) => {
      const day     = i + 1;
      const dateStr = `${yearMk}-${String(todayMonth).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      const bucket  = bookings.filter(b => mkDateOf(new Date(b.startTime)) === dateStr);
      return { label: String(day), ...sumStats(bucket) };
    });
  } else if (period === "year") {
    const SHORT_MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
    chart = SHORT_MONTHS.map((name, i) => {
      const monthStr = `${yearMk}-${String(i + 1).padStart(2, "0")}`;
      const bucket   = bookings.filter(b => mkMonthOf(new Date(b.startTime)) === monthStr);
      return { label: name, ...sumStats(bucket) };
    });
  } else {
    const years = [...new Set(bookings.map(b => mkYearOf(new Date(b.startTime))))].sort();
    if (years.length === 0) years.push(yearMk);
    chart = years.map(y => {
      const bucket = bookings.filter(b => mkYearOf(new Date(b.startTime)) === y);
      return { label: y, ...sumStats(bucket) };
    });
  }

  res.json({ success: true, data: { stats, trends, prevStats, chart, todaySchedule, upcomingDays, topServices, metrics } });
}));

// ═════════════════════════════════════════════════════════════════════════════
// BILLING & SUBSCRIPTION
// ═════════════════════════════════════════════════════════════════════════════

// ── GET /api/v1/client/subscription ────────────────────────────────────────
clientRouter.get("/subscription", asyncHandler(async (req, res) => {
  const subscription = await prisma.subscription.findUnique({
    where: { businessId: biz(req) },
    include: { subscriptionModel: true },
  });

  const plans = await prisma.subscriptionModel.findMany({
    where: { isActive: true },
    orderBy: { monthlyPrice: "asc" },
  });

  res.json({ success: true, data: { subscription, plans } });
}));

// ── GET /api/v1/client/notifications ────────────────────────────────────────
clientRouter.get("/notifications", asyncHandler(async (req, res) => {
  const businessId = biz(req);
  const now = new Date();
  const notifications = await prisma.adminNotification.findMany({
    where: {
      isActive: true,
      targetAudience: "client",
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      AND: [
        { OR: [{ targetType: "all" }, { targetBusinessId: businessId }] },
      ],
    },
    orderBy: { createdAt: "desc" },
    select: { id: true, message: true, messageKey: true, messageParams: true, createdAt: true },
  });
  res.json({ success: true, data: notifications });
}));

// ── PUT /api/v1/client/subscription ────────────────────────────────────────
// Opaque string, not `.uuid()` — the seeded plan ids are not valid UUIDs and
// `.uuid()` refused all of them. Same reasoning as the internal twin in
// internal.routes.ts; existence is enforced by the findUnique below. → DISC-28
const clientChangePlanSchema = z.object({
  subscriptionModelId: z.string().min(1).max(64),
});

clientRouter.put("/subscription", asyncHandler(async (req, res) => {
  const parsed = clientChangePlanSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "Invalid request body", details: parsed.error.flatten() },
    });
    return;
  }

  const businessId = biz(req);
  const { subscriptionModelId } = parsed.data;

  const planModel = await prisma.subscriptionModel.findUnique({ where: { id: subscriptionModelId } });
  if (!planModel) {
    res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Plan not found" } });
    return;
  }

  const existing = await prisma.subscription.findUnique({ where: { businessId } });
  if (!existing || existing.status === "cancelled") {
    res.status(400).json({ success: false, error: { code: "INVALID_STATE", message: "No active subscription to change" } });
    return;
  }

  const subscription = await prisma.subscription.update({
    where: { businessId },
    data: {
      subscriptionModelId: planModel.id,
      plan: planModel.name,
      monthlyFee: planModel.monthlyPrice,
    },
    include: { subscriptionModel: true },
  });

  void logAudit({ actorId: req.user.sub, action: "SUBSCRIPTION_PLAN_CHANGED", entityType: "subscription", businessId, metadata: { planName: planModel.name } });
  res.json({ success: true, data: subscription });
}));

// ═════════════════════════════════════════════════════════════════════════════
// ACTIVITY LOG
// ═════════════════════════════════════════════════════════════════════════════

// ── GET /api/v1/client/audit-logs ───────────────────────────────────────────
// Returns logs scoped to this business; hides internal-actor entries.
clientRouter.get("/audit-logs", asyncHandler(async (req, res) => {
  const businessId = biz(req);
  const entityType = req.query.entityType as string | undefined;
  const page = Math.max(1, parseInt(req.query.page as string) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit as string) || 20));
  const offset = (page - 1) * limit;

  const where: Record<string, unknown> = {
    businessId,
    actor: { role: { notIn: ["internalAdmin", "internalManager"] } },
  };
  if (entityType) where.entityType = entityType;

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

// ═════════════════════════════════════════════════════════════════════════════
// IN-APP NOTIFICATIONS (bell)
// ═════════════════════════════════════════════════════════════════════════════

// ── GET /api/v1/client/notifications/bell ───────────────────────────────────
clientRouter.get("/notifications/bell", asyncHandler(async (req, res) => {
  const businessId = biz(req);
  const notifications = await getBellNotifications(req.user.sub, req.user.role, businessId);
  const unreadCount = await getUnreadCount(req.user.sub, req.user.role, businessId);
  res.json({ success: true, data: { notifications, unreadCount } });
}));

// ── POST /api/v1/client/notifications/:id/read ──────────────────────────────
clientRouter.post("/notifications/:id/read", asyncHandler(async (req, res) => {
  const notifId = req.params.id as string;
  const existing = await prisma.adminNotification.findUnique({ where: { id: notifId }, select: { id: true } });
  if (!existing) {
    res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Notification not found" } });
    return;
  }
  await markAsRead(notifId, req.user.sub);
  res.json({ success: true, data: null });
}));

// ── POST /api/v1/client/notifications/read-all ──────────────────────────────
clientRouter.post("/notifications/read-all", asyncHandler(async (req, res) => {
  await markAllAsRead(req.user.sub, req.user.role, biz(req));
  res.json({ success: true, data: null });
}));
