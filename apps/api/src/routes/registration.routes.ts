import { Router, type IRouter, Request, Response } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { asyncHandler } from "../lib/async-handler";
import { normalizePhone, isValidMKPhone, generateBusinessSlug } from "@bookit/utils";
import {
  sendRegistrationConfirmation,
  sendAdminRegistrationAlert,
} from "../services/email.service";
import { notifyAdmins, notifyBusiness } from "../services/app-notifications.service";
import { registrationLimiter } from "../middleware/rate-limit.middleware";

export const registrationRouter: IRouter = Router();

// ── POST /api/v1/registrations ─────────────────────────────────────────────
// Public — a business owner submits an application. Creates a User (clientAdmin)
// and a Business (status: pending). No auth required.
const registrationSchema = z.object({
  // Owner details
  firstName: z.string().min(1).max(100),
  lastName: z.string().min(1).max(100),
  email: z.string().email(),
  phone: z.string().regex(/^07\d{7}$/, "Must be 9 digits starting with 07"),
  password: z.string().min(8).max(128),
  // Business details
  businessName: z.string().min(1).max(200),
  address: z.string().optional(),
  city: z.string().optional(),
  ebms: z.string().regex(/^\d{7}$/, "Must be exactly 7 digits"),
  edbs: z.string().regex(/^\d{13}$/, "Must be exactly 13 digits"),
  businessPhone: z.string().regex(/^07\d{7}$/, "Must be 9 digits starting with 07").optional(),
  businessEmail: z.string().email().optional().or(z.literal("")),
  website: z.string().url().optional().or(z.literal("")),
  mapsUrl: z.string().url().optional().or(z.literal("")),
  facebook: z.string().optional(),
  instagram: z.string().optional(),
  tiktok: z.string().optional(),
  logoUrl: z.string().url().optional().or(z.literal("")).nullable(),
  selectedPlanId: z.string().min(1).optional(),
});

registrationRouter.post("/", registrationLimiter, asyncHandler(async (req, res) => {
  const parsed = registrationSchema.safeParse(req.body);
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

  // Check for existing user with same email or phone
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

  // Check banned phone
  const banned = await prisma.bannedPhone.findUnique({ where: { phone: normalizedPhone } });
  if (banned) {
    res.status(403).json({
      success: false,
      error: { code: "PHONE_BANNED", message: "This phone number has been banned" },
    });
    return;
  }

  // Generate slug from business name
  const slug = generateBusinessSlug(data.businessName);

  const passwordHash = await bcrypt.hash(data.password, 10);

  // Create user + business in a transaction
  const result = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        email: data.email,
        phone: normalizedPhone,
        passwordHash,
        role: "clientAdmin",
        firstName: data.firstName,
        lastName: data.lastName,
        isVerified: false,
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
        website: data.website || null,
        mapsUrl: data.mapsUrl || null,
        facebook: data.facebook ?? null,
        instagram: data.instagram ?? null,
        tiktok: data.tiktok ?? null,
        logoUrl: data.logoUrl || null,
        status: "pending",
      },
    });

    // Create empty balance row
    await tx.businessBalance.create({
      data: { businessId: business.id, balance: 0 },
    });

    // Create subscription if a plan was selected
    let subscription = null;
    if (data.selectedPlanId) {
      const planModel = await tx.subscriptionModel.findUnique({
        where: { id: data.selectedPlanId },
      });
      if (planModel) {
        const now = new Date();
        const trialEnd = planModel.trialDays > 0
          ? new Date(now.getTime() + planModel.trialDays * 86400000)
          : null;

        subscription = await tx.subscription.create({
          data: {
            businessId: business.id,
            subscriptionModelId: planModel.id,
            plan: planModel.name,
            status: planModel.trialDays > 0 ? "trial" : "active",
            monthlyFee: planModel.monthlyPrice,
            startDate: now,
            trialEndDate: trialEnd,
            nextBillingDate: trialEnd ?? now,
          },
        });
      }
    }

    return { user, business, subscription };
  });

  // ── Send emails + in-app notifications (non-blocking) ──────────────────────
  Promise.allSettled([
    sendRegistrationConfirmation({
      firstName: result.user.firstName,
      email: result.user.email,
      businessName: result.business.name,
    }),
    sendAdminRegistrationAlert({
      firstName: result.user.firstName,
      lastName: result.user.lastName,
      email: result.user.email,
      phone: result.user.phone,
      businessName: result.business.name,
      city: result.business.city,
      ebms: result.business.ebms,
      edbs: result.business.edbs,
      businessId: result.business.id,
    }),
    notifyBusiness({
      businessId: result.business.id,
      category: "ONBOARDING_REMINDER",
      message: "Welcome to Calendra! Please complete your onboarding setup to start accepting bookings.",
      messageKey: "notifOnboardingReminder",
      messageParams: { businessName: result.business.name },
      link: "/client/settings",
    }),
    notifyAdmins({
      category: "REGISTRATION",
      message: `New registration: ${result.business.name} (${result.user.firstName} ${result.user.lastName}). Review the application.`,
      messageKey: "notifRegistration",
      messageParams: {
        businessName: result.business.name,
        ownerName: `${result.user.firstName} ${result.user.lastName}`,
      },
      link: `/internal/registrations/${result.business.id}`,
      targetBusinessId: result.business.id,
    }),
  ]).then((results) => {
    results.forEach((r, i) => {
      if (r.status === "rejected") {
        console.error(`[registration] post-signup task #${i} failed:`, r.reason);
      }
    });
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
