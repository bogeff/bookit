// ─────────────────────────────────────────────────────────────────────────────
// Dental chart endpoints. Mounted at /api/v1/client/dental.
//
// Every route in here carries four guards, and each one is load-bearing:
//
//   authenticate        — who
//   requireRole         — a client role
//   tenantGuard         — a business scope exists
//   denyImpersonation   — not a ghost session (DISC-22: Article 9 data, and
//                         nothing audits reads)
//   requireFeature      — the business bought the dental module (ADR-0013)
//
// → brain/03-Architecture/Dental-Chart-Specification.md, FEAT-43
// ─────────────────────────────────────────────────────────────────────────────

import { Router, type IRouter, Request, Response } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { asyncHandler } from "../lib/async-handler";
import { authenticate, requireRole } from "../middleware/auth.middleware";
import { tenantGuard } from "../middleware/tenant.middleware";
import { requireFeature, denyImpersonation } from "../middleware/feature.middleware";
import { customerPhoneStoredSchema } from "../lib/booking-validation";
import { logAudit } from "../services/audit.service";
import {
  DentalError,
  createToothEvent,
  getChart,
  getToothHistory,
  listPatients,
} from "../services/dental.service";

export const dentalRouter: IRouter = Router();

dentalRouter.use(
  authenticate,
  requireRole("clientAdmin", "clientManager"),
  tenantGuard,
  denyImpersonation,
  requireFeature("dental_chart"),
);

function biz(req: Request): string {
  return req.user.businessId!;
}

// Same helper as internal.routes.ts: Express types a param as string | string[].
function param(req: Request, name: string): string {
  const val = req.params[name];
  return Array.isArray(val) ? val[0] : val;
}

/** Turns a DentalError into its response; rethrows anything else. */
function fail(res: Response, err: unknown): void {
  if (err instanceof DentalError) {
    res.status(err.status).json({
      success: false,
      error: { code: err.code, message: err.message },
    });
    return;
  }
  throw err;
}

// These mirror the Prisma enums. Restated rather than imported so a schema
// change that drops a value fails the build here too.
const TOOTH_EVENT_TYPES = [
  "caries",
  "filling",
  "root_canal",
  "crown",
  "bridge_abutment",
  "bridge_pontic",
  "implant",
  "extraction",
  "missing",
  "note",
] as const;

const TOOTH_EVENT_STATES = [
  "finding",
  "planned",
  "done_here",
  "pre_existing",
  "resolved",
] as const;

/** `?asOf=2026-09-14` or a full ISO instant. Invalid input is refused, never ignored. */
const asOfSchema = z
  .string()
  .optional()
  .transform((v, ctx) => {
    if (!v) return undefined;
    const d = new Date(v);
    if (Number.isNaN(d.getTime())) {
      ctx.addIssue({ code: "custom", message: "asOf is not a valid date" });
      return undefined;
    }
    return d;
  });

// ═════════════════════════════════════════════════════════════════════════════
// PATIENTS
// ═════════════════════════════════════════════════════════════════════════════

// ── GET /api/v1/client/dental/patients ──────────────────────────────────────
dentalRouter.get(
  "/patients",
  asyncHandler(async (req, res) => {
    const search = typeof req.query.search === "string" ? req.query.search.trim() : undefined;
    const patients = await listPatients({ businessId: biz(req), search: search || undefined });
    res.json({ success: true, data: patients });
  }),
);

const createPatientSchema = z
  .object({
    // Either an existing customer, or a phone to resolve-or-create one from.
    customerId: z.string().uuid().optional(),
    phone: customerPhoneStoredSchema.optional(),
    customerName: z.string().min(1).max(120).optional(),
    firstName: z.string().min(1).max(60),
    lastName: z.string().max(60).optional(),
    dateOfBirth: z.string().optional(),
    isSelf: z.boolean().optional(),
  })
  .refine((v) => Boolean(v.customerId) !== Boolean(v.phone), {
    message: "Provide exactly one of customerId or phone",
  });

// ── POST /api/v1/client/dental/patients ─────────────────────────────────────
// A patient hangs off a customer: the customer is the contact and payer, the
// patient is the subject of care. One phone legitimately means several people —
// a parent booking for three children — which is why these are two tables.
dentalRouter.post(
  "/patients",
  asyncHandler(async (req, res) => {
    const parsed = createPatientSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: { code: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message ?? "Invalid body" },
      });
      return;
    }
    const body = parsed.data;
    const businessId = biz(req);

    let dob: Date | null = null;
    if (body.dateOfBirth) {
      const d = new Date(body.dateOfBirth);
      if (Number.isNaN(d.getTime())) {
        res.status(400).json({
          success: false,
          error: { code: "VALIDATION_ERROR", message: "dateOfBirth is not a valid date" },
        });
        return;
      }
      dob = d;
    }

    const patient = await prisma.$transaction(async (tx) => {
      let customerId = body.customerId;

      if (customerId) {
        // Scope check inside the transaction: a customer id from another
        // business must not become this business's patient.
        const existing = await tx.customer.findFirst({
          where: { id: customerId, businessId },
          select: { id: true },
        });
        if (!existing) {
          throw new DentalError(404, "NOT_FOUND", "Customer not found");
        }
      } else {
        // Resolve-or-create on the natural key. The phone is already normalised
        // to E.164 by the schema, so this cannot create a second customer for
        // the same person written a different way.
        const customer = await tx.customer.upsert({
          where: { businessId_phone: { businessId, phone: body.phone! } },
          // An existing customer's name is not overwritten by this call — a
          // clinical record is not the place to rewrite the contact.
          update: {},
          create: {
            businessId,
            phone: body.phone!,
            name: body.customerName ?? `${body.firstName} ${body.lastName ?? ""}`.trim(),
          },
          select: { id: true },
        });
        customerId = customer.id;
      }

      return tx.patient.create({
        data: {
          customerId: customerId!,
          firstName: body.firstName,
          lastName: body.lastName ?? null,
          dateOfBirth: dob,
          isSelf: body.isSelf ?? true,
        },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          dateOfBirth: true,
          isSelf: true,
          customer: { select: { id: true, name: true, phone: true } },
        },
      });
    }).catch((err: unknown) => {
      fail(res, err);
      return null;
    });

    if (!patient) return;

    // The actor is who *typed* it. The clinical attribution on an event is its
    // own staffId — see dental.service.ts.
    await logAudit({
      actorId: req.user.sub,
      action: "DENTAL_PATIENT_CREATED",
      targetId: patient.id,
      entityType: "Patient",
      businessId,
      // No name, no phone: ADR-0011 decision 5 — audit metadata references ids
      // and lets the reader join.
      metadata: { patientId: patient.id, customerId: patient.customer.id },
    });

    res.status(201).json({ success: true, data: patient });
  }),
);

// ═════════════════════════════════════════════════════════════════════════════
// THE CHART
// ═════════════════════════════════════════════════════════════════════════════

// ── GET /api/v1/client/dental/patients/:id/chart ─────────────────────────────
// `?asOf=` returns the chart as it stood that day, cutting on `recordedAt`.
dentalRouter.get(
  "/patients/:id/chart",
  asyncHandler(async (req, res) => {
    const asOf = asOfSchema.safeParse(req.query.asOf);
    if (!asOf.success) {
      res.status(400).json({
        success: false,
        error: { code: "VALIDATION_ERROR", message: "asOf is not a valid date" },
      });
      return;
    }

    try {
      const result = await getChart(param(req, "id"), biz(req), asOf.data);
      res.json({ success: true, data: result });
    } catch (err) {
      fail(res, err);
    }
  }),
);

// ── GET /api/v1/client/dental/patients/:id/teeth/:toothCode ──────────────────
dentalRouter.get(
  "/patients/:id/teeth/:toothCode",
  asyncHandler(async (req, res) => {
    const asOf = asOfSchema.safeParse(req.query.asOf);
    if (!asOf.success) {
      res.status(400).json({
        success: false,
        error: { code: "VALIDATION_ERROR", message: "asOf is not a valid date" },
      });
      return;
    }

    try {
      const result = await getToothHistory(
        param(req, "id"),
        biz(req),
        param(req, "toothCode"),
        asOf.data,
      );
      res.json({ success: true, data: result });
    } catch (err) {
      fail(res, err);
    }
  }),
);

const createToothEventSchema = z.object({
  toothCode: z.string().min(2).max(2),
  // Empty means whole-tooth — an extraction or an implant has no surface.
  surfaces: z.array(z.enum(["M", "O", "D", "B", "L", "I"])).default([]),
  eventType: z.enum(TOOTH_EVENT_TYPES),
  state: z.enum(TOOTH_EVENT_STATES),
  detail: z.record(z.string(), z.unknown()).optional(),
  notes: z.string().max(2000).optional(),
  /** Clinical date. Defaults to now, because most entries are same-day. */
  performedAt: z.string().optional(),
  staffId: z.string().uuid(),
  bookingId: z.string().uuid().optional(),
  supersedesId: z.string().uuid().optional(),
});

// ── POST /api/v1/client/dental/patients/:id/tooth-events ─────────────────────
// Append-only. A correction passes `supersedesId`; nothing is ever edited.
dentalRouter.post(
  "/patients/:id/tooth-events",
  asyncHandler(async (req, res) => {
    const parsed = createToothEventSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: parsed.error.issues[0]?.message ?? "Invalid body",
        },
      });
      return;
    }
    const body = parsed.data;

    let performedAt = new Date();
    if (body.performedAt) {
      const d = new Date(body.performedAt);
      if (Number.isNaN(d.getTime())) {
        res.status(400).json({
          success: false,
          error: { code: "VALIDATION_ERROR", message: "performedAt is not a valid date" },
        });
        return;
      }
      performedAt = d;
    }

    try {
      const event = await createToothEvent({
        patientId: param(req, "id"),
        businessId: biz(req),
        toothCode: body.toothCode,
        surfaces: body.surfaces,
        eventType: body.eventType,
        state: body.state,
        detail: body.detail,
        notes: body.notes ?? null,
        performedAt,
        staffId: body.staffId,
        bookingId: body.bookingId ?? null,
        supersedesId: body.supersedesId ?? null,
      });

      await logAudit({
        actorId: req.user.sub,
        action: body.supersedesId ? "DENTAL_EVENT_SUPERSEDED" : "DENTAL_EVENT_CREATED",
        targetId: event.id,
        entityType: "ToothEvent",
        businessId: biz(req),
        metadata: {
          patientId: param(req, "id"),
          toothCode: event.toothCode,
          eventType: event.eventType,
          state: event.state,
          ...(body.supersedesId ? { supersededId: body.supersedesId } : {}),
        },
      });

      res.status(201).json({ success: true, data: event });
    } catch (err) {
      fail(res, err);
    }
  }),
);
