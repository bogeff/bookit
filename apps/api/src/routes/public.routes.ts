import { Router, type IRouter, Request, Response } from "express";
import { z } from "zod";
import jwt from "jsonwebtoken";
import { prisma } from "../lib/prisma";
import { asyncHandler } from "../lib/async-handler";
import { normalizePhone, isValidMKPhone, calculateDeposit, resolveDepositConfig } from "@bookit/utils";
import { sendOtp, verifyOtp } from "../services/otp.service";
import { getAvailability } from "../services/availability.service";
import { createBooking, cancelBookingByToken } from "../services/booking.service";
import {
  otpSendLimiter,
  otpVerifyLimiter,
  bookingLimiter,
  cancelBookingLimiter,
} from "../middleware/rate-limit.middleware";
import { checkAndNotifyOnboardingComplete } from "../services/app-notifications.service";
import {
  customerNameSchema,
  customerPhoneSchema,
  checkBookable,
  checkBookingWindow,
  type BookabilityFailure,
  type BookingWindowFailure,
} from "../lib/booking-validation";
import { BOOKING_TOKEN_SECRET } from "../lib/jwt";
import { BOOKING_TOKEN_TTL_MINUTES, MAX_ADVANCE_BOOKING_DAYS } from "@bookit/config";
import type { BookingTokenPayload } from "@bookit/types";

export const publicRouter: IRouter = Router();

// A business that has switched online reservations off is not missing — it is
// present and refusing. 403 says so, and the distinct code lets the frontend
// explain it rather than showing a generic "not found". → DISC-11
function respondUnbookable(res: Response, reason: BookabilityFailure): void {
  if (reason === "ONLINE_BOOKING_DISABLED") {
    res.status(403).json({
      success: false,
      error: {
        code: "ONLINE_BOOKING_DISABLED",
        message: "This business is not accepting online bookings at the moment",
      },
    });
    return;
  }
  res.status(404).json({
    success: false,
    error: { code: "NOT_FOUND", message: "Business not found" },
  });
}

// A slot the customer may not book because of when it is, not what it is.
// → IMP-04, IMP-05
function respondOutsideWindow(res: Response, reason: BookingWindowFailure): void {
  const message =
    reason === "IN_THE_PAST"
      ? "That time has already passed"
      : `Bookings can be made up to ${MAX_ADVANCE_BOOKING_DAYS} days ahead`;
  res.status(400).json({ success: false, error: { code: reason, message } });
}

// ═════════════════════════════════════════════════════════════════════════════
// BUSINESS PROFILE (PUBLIC)
// ═════════════════════════════════════════════════════════════════════════════

// ── GET /api/v1/public/businesses/search ────────────────────────────────────
// Query: ?q=<text>&limit=<n>  (text searches name/city; approved only)
publicRouter.get("/businesses/search", asyncHandler(async (req, res) => {
  const q = (req.query.q as string | undefined)?.trim() ?? "";
  const limitRaw = parseInt((req.query.limit as string | undefined) ?? "12", 10);
  const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(limitRaw, 1), 50) : 12;

  const businesses = await prisma.business.findMany({
    where: {
      status: "approved",
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" } },
              { city: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    orderBy: { createdAt: "desc" },
    take: limit,
    select: {
      id: true,
      slug: true,
      name: true,
      city: true,
      address: true,
      logoUrl: true,
    },
  });

  res.json({ success: true, data: businesses });
}));

// ── GET /api/v1/public/businesses/:slug ─────────────────────────────────────
publicRouter.get("/businesses/:slug", asyncHandler(async (req, res) => {
  const business = await prisma.business.findUnique({
    where: { slug: req.params.slug as string },
    include: {
      services: {
        where: { isActive: true },
        orderBy: { sortOrder: "asc" },
        select: {
          id: true, name: true, description: true, durationMinutes: true, price: true,
          noShowDeposit: true, depositType: true, depositValue: true, customSlots: true,
          staffServices: {
            where: { staff: { isActive: true } },
            select: { staff: { select: { id: true, firstName: true, lastName: true, photoUrl: true, showOnPublicProfile: true } } },
          },
        },
      },
      staff: {
        where: { isActive: true },
        select: { id: true, firstName: true, lastName: true, photoUrl: true, showOnPublicProfile: true },
      },
      businessHours: {
        orderBy: { dayOfWeek: "asc" },
        select: { dayOfWeek: true, openTime: true, closeTime: true },
      },
      depositConfig: {
        select: { mode: true, amount: true, deadlineHours: true, isActive: true },
      },
      reviews: {
        where: { isHidden: false },
        orderBy: { createdAt: "desc" },
        take: 10,
        select: { id: true, customerName: true, rating: true, comment: true, response: true, createdAt: true },
      },
    },
  });

  if (!business || (business.status !== "approved" && business.status !== "pending")) {
    res.status(404).json({
      success: false,
      error: { code: "NOT_FOUND", message: "Business not found" },
    });
    return;
  }

  // Calculate average rating
  const allReviews = await prisma.review.findMany({
    where: { businessId: business.id, isHidden: false },
    select: { rating: true },
  });
  const avgRating = allReviews.length > 0
    ? allReviews.reduce((sum, r) => sum + r.rating, 0) / allReviews.length
    : null;

  // Check for an active blocked period (today falls within a closure range)
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const activeClosure = await prisma.businessClosure.findFirst({
    where: {
      businessId: business.id,
      date: { lte: todayStart },
      OR: [
        { endDate: null, date: todayStart },
        { endDate: { gte: todayStart } },
      ],
    },
    select: { reason: true },
  });

  const { status, ...publicData } = business;

  res.json({
    success: true,
    data: {
      ...publicData,
      averageRating: avgRating ? Math.round(avgRating * 10) / 10 : null,
      reviewCount: allReviews.length,
      activeClosure: activeClosure ?? null,
    },
  });
}));

// ═════════════════════════════════════════════════════════════════════════════
// HOMEPAGE CONFIG (PUBLIC)
// ═════════════════════════════════════════════════════════════════════════════

// ── GET /api/v1/public/homepage-config ─────────────────────────────────────
publicRouter.get("/homepage-config", asyncHandler(async (_req: Request, res: Response) => {
  const config = await prisma.homepageConfig.findUnique({ where: { id: "singleton" } });

  res.json({
    success: true,
    data: {
      showPricing: config?.showPricing ?? true,
      showSearchAndBusinesses: config?.showSearchAndBusinesses ?? true,
      maxBusinessesShown: config?.maxBusinessesShown ?? 20,
    },
  });
}));

// ═════════════════════════════════════════════════════════════════════════════
// SUBSCRIPTION MODELS (PUBLIC PRICING)
// ═════════════════════════════════════════════════════════════════════════════

// ── GET /api/v1/public/subscription-models ─────────────────────────────────
publicRouter.get("/subscription-models", asyncHandler(async (_req: Request, res: Response) => {
  const models = await prisma.subscriptionModel.findMany({
    where: {
      isActive: true,
      OR: [
        { expiryDate: null },
        { expiryDate: { gt: new Date() } },
      ],
    },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      name: true,
      monthlyPrice: true,
      discount: true,
      annualDiscount: true,
      trialDays: true,
      features: true,
      isPopular: true,
    },
  });

  res.json({ success: true, data: models });
}));

// ═════════════════════════════════════════════════════════════════════════════
// AVAILABILITY
// ═════════════════════════════════════════════════════════════════════════════

// ── GET /api/v1/public/businesses/:slug/availability ────────────────────────
// Query: ?serviceId=...&date=YYYY-MM-DD&staffId=... (staffId optional)
publicRouter.get("/businesses/:slug/availability", asyncHandler(async (req, res) => {
  const serviceId = req.query.serviceId as string;
  const date = req.query.date as string;
  const staffId = req.query.staffId as string | undefined;

  if (!serviceId || !date) {
    res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "serviceId and date are required" },
    });
    return;
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "date must be YYYY-MM-DD" },
    });
    return;
  }

  const business = await prisma.business.findUnique({
    where: { slug: req.params.slug as string },
    select: { id: true, status: true, isOnlineBookingEnabled: true },
  });

  const unbookable = checkBookable(business);
  if (unbookable || !business) {
    respondUnbookable(res, unbookable ?? "NOT_FOUND");
    return;
  }

  const slots = await getAvailability({
    businessId: business.id,
    serviceId,
    date,
    staffId,
  });

  res.json({ success: true, data: slots });
}));

// ═════════════════════════════════════════════════════════════════════════════
// OTP
// ═════════════════════════════════════════════════════════════════════════════

// ── POST /api/v1/public/otp/send ────────────────────────────────────────────
const otpSendSchema = z.object({ phone: z.string().min(8) });

publicRouter.post("/otp/send", otpSendLimiter, asyncHandler(async (req, res) => {
  const parsed = otpSendSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "Phone is required" },
    });
    return;
  }

  const phone = normalizePhone(parsed.data.phone);
  if (!isValidMKPhone(phone)) {
    res.status(400).json({
      success: false,
      error: { code: "INVALID_PHONE", message: "Phone must be a valid Macedonian number" },
    });
    return;
  }

  const result = await sendOtp(phone);

  if (!result.success) {
    res.status(429).json({
      success: false,
      error: { code: "OTP_FAILED", message: result.error ?? "Failed to send OTP" },
    });
    return;
  }

  res.json({ success: true, data: { message: "OTP sent" } });
}));

// ── POST /api/v1/public/otp/verify ──────────────────────────────────────────
// Returns a short-lived bookingToken for use in POST /public/bookings
const otpVerifySchema = z.object({
  phone: z.string().min(8),
  code: z.string().length(6),
});

publicRouter.post("/otp/verify", otpVerifyLimiter, asyncHandler(async (req, res) => {
  const parsed = otpVerifySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "Phone and 6-digit code are required" },
    });
    return;
  }

  const phone = normalizePhone(parsed.data.phone);
  const valid = await verifyOtp(phone, parsed.data.code);

  if (!valid) {
    res.status(401).json({
      success: false,
      error: { code: "INVALID_OTP", message: "Invalid or expired code" },
    });
    return;
  }

  // Issue a short-lived booking token (not a general auth JWT)
  const payload: BookingTokenPayload = { phone, type: "booking" };
  const bookingToken = jwt.sign(payload, BOOKING_TOKEN_SECRET, {
    expiresIn: `${BOOKING_TOKEN_TTL_MINUTES}m`,
  } as jwt.SignOptions);

  res.json({ success: true, data: { bookingToken } });
}));

// ═════════════════════════════════════════════════════════════════════════════
// BOOKING
// ═════════════════════════════════════════════════════════════════════════════

// ── POST /api/v1/public/bookings ────────────────────────────────────────────
// Imported from shared validation module so tests can import them independently


const createBookingSchema = z.object({
  businessSlug: z.string(),
  serviceId: z.string().uuid(),
  staffId: z.string().uuid(),
  startTime: z.string().datetime(),
  customerName: customerNameSchema,
  customerPhone: customerPhoneSchema,
  bookingToken: z.string(), // from OTP verify
});

publicRouter.post("/bookings", bookingLimiter, asyncHandler(async (req, res) => {
  const parsed = createBookingSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "Invalid request body", details: parsed.error.flatten() },
    });
    return;
  }

  const data = parsed.data;
  const phone = normalizePhone(data.customerPhone);

  // Verify the booking token
  let tokenPayload: BookingTokenPayload;
  try {
    tokenPayload = jwt.verify(data.bookingToken, BOOKING_TOKEN_SECRET) as BookingTokenPayload;
  } catch {
    res.status(401).json({
      success: false,
      error: { code: "INVALID_TOKEN", message: "Invalid or expired booking token. Please verify your phone again." },
    });
    return;
  }

  if (tokenPayload.type !== "booking" || tokenPayload.phone !== phone) {
    res.status(401).json({
      success: false,
      error: { code: "INVALID_TOKEN", message: "Booking token does not match the provided phone number" },
    });
    return;
  }

  // Check banned phone
  const banned = await prisma.bannedPhone.findUnique({ where: { phone } });
  if (banned) {
    res.status(403).json({
      success: false,
      error: { code: "PHONE_BANNED", message: "This phone number has been suspended" },
    });
    return;
  }

  // Resolve business
  const business = await prisma.business.findUnique({
    where: { slug: data.businessSlug },
    select: { id: true, status: true, isOnlineBookingEnabled: true },
  });
  const unbookable = checkBookable(business);
  if (unbookable || !business) {
    respondUnbookable(res, unbookable ?? "NOT_FOUND");
    return;
  }

  // Resolve service for end time
  const service = await prisma.service.findFirst({
    where: { id: data.serviceId, businessId: business.id, isActive: true },
  });
  if (!service) {
    res.status(404).json({
      success: false,
      error: { code: "NOT_FOUND", message: "Service not found" },
    });
    return;
  }

  const startTime = new Date(data.startTime);
  const outsideWindow = checkBookingWindow(startTime, MAX_ADVANCE_BOOKING_DAYS);
  if (outsideWindow) {
    respondOutsideWindow(res, outsideWindow);
    return;
  }
  const endTime = new Date(startTime.getTime() + service.durationMinutes * 60 * 1000);

  // Check if registered user exists for this phone
  const existingUser = await prisma.user.findUnique({ where: { phone } });

  try {
    const result = await createBooking({
      businessId: business.id,
      staffId: data.staffId,
      serviceId: data.serviceId,
      customerPhone: phone,
      customerName: data.customerName,
      startTime,
      endTime,
      userId: existingUser?.id,
    });

    // A new public booking can be the final step that completes onboarding
    // for the owning business — fire the check (idempotent + fire-and-forget).
    checkAndNotifyOnboardingComplete(business.id).catch(console.error);

    res.status(201).json({
      success: true,
      data: {
        bookingId: result.booking.id,
        bookingToken: result.bookingToken,
        status: result.booking.status,
        startTime: result.booking.startTime,
        endTime: result.booking.endTime,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    if (message === "SLOT_CONFLICT") {
      res.status(409).json({
        success: false,
        error: { code: "SLOT_CONFLICT", message: "This time slot is no longer available" },
      });
      return;
    }
    if (message === "STAFF_NOT_FOUND" || message === "SERVICE_NOT_FOUND") {
      res.status(404).json({
        success: false,
        error: { code: message, message: "Service or staff not available for this business" },
      });
      return;
    }
    res.status(500).json({
      success: false,
      error: { code: "INTERNAL_ERROR", message: "Failed to create booking" },
    });
  }
}));

// ── POST /api/v1/public/bookings/deposit ────────────────────────────────────
// Deposit-gated booking — no OTP required; the deposit itself is the trust signal
const depositBookingSchema = z.object({
  businessSlug: z.string(),
  serviceId: z.string().uuid(),
  staffId: z.string().uuid(),
  startTime: z.string().datetime(),
  customerName: customerNameSchema,
  customerPhone: customerPhoneSchema,
});

publicRouter.post("/bookings/deposit", bookingLimiter, asyncHandler(async (req, res) => {
  const parsed = depositBookingSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "Invalid request body", details: parsed.error.flatten() },
    });
    return;
  }

  const data = parsed.data;
  const phone = normalizePhone(data.customerPhone);

  // Check banned phone
  const banned = await prisma.bannedPhone.findUnique({ where: { phone } });
  if (banned) {
    res.status(403).json({ success: false, error: { code: "PHONE_BANNED", message: "This phone number has been suspended" } });
    return;
  }

  // Resolve business
  const business = await prisma.business.findUnique({
    where: { slug: data.businessSlug },
    select: { id: true, status: true, isOnlineBookingEnabled: true },
  });
  const unbookable = checkBookable(business);
  if (unbookable || !business) {
    respondUnbookable(res, unbookable ?? "NOT_FOUND");
    return;
  }

  // Resolve service and verify it has a deposit configured
  const service = await prisma.service.findFirst({
    where: { id: data.serviceId, businessId: business.id, isActive: true },
  });
  if (!service) {
    res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Service not found" } });
    return;
  }
  // Resolve which of the two deposit configurations applies, then charge what
  // the shared helper says — never a second inline calculation. → DISC-01/02
  const businessDeposit = await prisma.depositConfig.findUnique({
    where: { businessId: business.id },
  });
  const depositConfig = resolveDepositConfig(
    {
      noShowDeposit: service.noShowDeposit,
      depositType:   service.depositType,
      depositValue:  service.depositValue == null ? null : Number(service.depositValue),
    },
    businessDeposit && businessDeposit.isActive
      ? {
          mode:          businessDeposit.mode,
          amount:        Number(businessDeposit.amount),
          deadlineHours: businessDeposit.deadlineHours,
        }
      : null
  );
  if (!depositConfig) {
    res.status(400).json({ success: false, error: { code: "NO_DEPOSIT", message: "This service does not require a deposit" } });
    return;
  }

  const depositCharged = calculateDeposit(Number(service.price), depositConfig);

  const startTime = new Date(data.startTime);
  const outsideWindow = checkBookingWindow(startTime, MAX_ADVANCE_BOOKING_DAYS);
  if (outsideWindow) {
    respondOutsideWindow(res, outsideWindow);
    return;
  }
  const endTime = new Date(startTime.getTime() + service.durationMinutes * 60 * 1000);

  const existingUser = await prisma.user.findUnique({ where: { phone } });

  try {
    const result = await createBooking({
      businessId: business.id,
      staffId: data.staffId,
      serviceId: data.serviceId,
      customerPhone: phone,
      customerName: data.customerName,
      startTime,
      endTime,
      userId: existingUser?.id,
    });

    // Record the collected deposit as a completed Payment so it shows up
    // on the client dashboard analytics and internal appointments page.
    await prisma.payment.create({
      data: {
        bookingId: result.booking.id,
        type:      "deposit",
        amount:    depositCharged,
        status:    "completed",
        processedAt: new Date(),
      },
    });

    res.status(201).json({
      success: true,
      data: {
        bookingId: result.booking.id,
        bookingToken: result.bookingToken,
        status: result.booking.status,
        startTime: result.booking.startTime,
        endTime: result.booking.endTime,
        depositCharged,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    if (message === "SLOT_CONFLICT") {
      res.status(409).json({ success: false, error: { code: "SLOT_CONFLICT", message: "This time slot is no longer available" } });
      return;
    }
    if (message === "STAFF_NOT_FOUND" || message === "SERVICE_NOT_FOUND") {
      res.status(404).json({ success: false, error: { code: message, message: "Service or staff not available for this business" } });
      return;
    }
    res.status(500).json({ success: false, error: { code: "INTERNAL_ERROR", message: "Failed to create booking" } });
  }
}));

// ── DELETE /api/v1/public/bookings/:token ───────────────────────────────────
// Customer self-cancel using their booking token (from confirmation SMS).
//
// Until 2026-11-28 this was the only state-changing public route with no
// limiter, while /otp/send, /otp/verify, /bookings and /bookings/deposit all
// had one. Not a brute-force hole — the token is 48 bits — but it left
// unbounded attempts against a token obtained elsewhere, and an unthrottled
// indexed lookup against a scale-to-zero database is a cheap way to hold the
// compute awake. → IMP-40, and see the limiter's own comment for the numbers.
publicRouter.delete("/bookings/:token", cancelBookingLimiter, asyncHandler(async (req, res) => {
  const result = await cancelBookingByToken(req.params.token as string);

  if (!result.success) {
    res.status(400).json({
      success: false,
      error: { code: "CANCEL_FAILED", message: result.error },
    });
    return;
  }

  res.json({
    success: true,
    data: {
      message: "Booking cancelled",
      penaltyAmount: result.penaltyAmount ?? 0,
    },
  });
}));
