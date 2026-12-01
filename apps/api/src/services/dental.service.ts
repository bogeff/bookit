// ─────────────────────────────────────────────────────────────────────────────
// Dental chart — the write path and the read fold.
//
// → brain/03-Architecture/Dental-Chart-Specification.md, FEAT-43
//
// Two rules this file exists to hold:
//
//   1. **Every query reaches the business through the customer.** A `Patient`
//      has no `businessId` of its own — it hangs off `Customer`, which is
//      scoped per business. So tenant isolation here is a nested filter, not a
//      column, and forgetting it would surface a clinic's patient at a salon.
//      `assertPatientInBusiness()` is the only way in.
//   2. **Nothing is ever updated or deleted.** A correction writes a new event
//      and points the old one at it. The one `update` in this file sets
//      `supersededById`, which is the superseding link itself.
// ─────────────────────────────────────────────────────────────────────────────

import { chartAsOf, foldTooth, isValidToothCode, type ToothEventLike } from "@bookit/utils";
import type { Chart, ToothState } from "@bookit/utils";
import { prisma } from "../lib/prisma";

/** The columns the chart needs. `detail` is excluded from list reads — it can be large. */
const EVENT_SELECT = {
  id: true,
  toothCode: true,
  surfaces: true,
  eventType: true,
  state: true,
  notes: true,
  performedAt: true,
  recordedAt: true,
  staffId: true,
  bookingId: true,
  supersededById: true,
} as const;

export class DentalError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/**
 * Loads a patient, refusing one that belongs to another business.
 *
 * The nested `customer.businessId` filter is the tenant boundary for the whole
 * module. A 404 rather than a 403 on a mismatch: whether a patient id exists at
 * all is not something another business should be able to probe.
 */
export async function assertPatientInBusiness(patientId: string, businessId: string) {
  const patient = await prisma.patient.findFirst({
    where: { id: patientId, customer: { businessId } },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      dateOfBirth: true,
      isSelf: true,
      customerId: true,
      customer: { select: { id: true, name: true, phone: true, erasedAt: true } },
    },
  });
  if (!patient) {
    throw new DentalError(404, "NOT_FOUND", "Patient not found");
  }
  return patient;
}

/** Every visible event for a patient, oldest first. Superseded rows are included — the fold drops them. */
async function loadEvents(patientId: string) {
  return prisma.toothEvent.findMany({
    where: { patientId },
    select: EVENT_SELECT,
    orderBy: { performedAt: "asc" },
  });
}

export interface ChartResult {
  patient: Awaited<ReturnType<typeof assertPatientInBusiness>>;
  chart: Chart;
  /** Echoed back so a client rendering a past chart can label it. */
  asOf: string | null;
}

/**
 * The patient's chart, optionally as it stood on a past date.
 *
 * `asOf` cuts on `recordedAt` — "what did we know that day" — which is why a
 * back-dated crown does not appear on a chart for the day before it was typed.
 * → Dental-Chart-Specification §5.
 */
export async function getChart(
  patientId: string,
  businessId: string,
  asOf?: Date,
): Promise<ChartResult> {
  const patient = await assertPatientInBusiness(patientId, businessId);
  const events = await loadEvents(patientId);
  return {
    patient,
    chart: chartAsOf(events as unknown as ToothEventLike[], asOf),
    asOf: asOf ? asOf.toISOString() : null,
  };
}

export interface ToothHistoryResult {
  toothCode: string;
  state: ToothState;
  /** Newest first — a history is read backwards. Superseded rows are included and marked. */
  events: Awaited<ReturnType<typeof loadEvents>>;
}

/**
 * One tooth: its folded state, plus its full event history including
 * corrections. **Superseded events are returned, not hidden** — the record of a
 * mistake is part of a clinical record, and a reader who cannot see the
 * correction cannot audit it.
 */
export async function getToothHistory(
  patientId: string,
  businessId: string,
  toothCode: string,
  asOf?: Date,
): Promise<ToothHistoryResult> {
  if (!isValidToothCode(toothCode)) {
    throw new DentalError(400, "VALIDATION_ERROR", "Not a valid FDI tooth code");
  }
  await assertPatientInBusiness(patientId, businessId);

  const events = await prisma.toothEvent.findMany({
    where: { patientId, toothCode },
    select: EVENT_SELECT,
    orderBy: { performedAt: "asc" },
  });

  const state = foldTooth(events as unknown as ToothEventLike[], { asOf });
  return {
    toothCode,
    // `foldTooth` reads the code off the first event, so a tooth with no events
    // yet would come back with an empty one.
    state: { ...state, toothCode },
    events: [...events].reverse(),
  };
}

export interface CreateToothEventInput {
  patientId: string;
  businessId: string;
  toothCode: string;
  surfaces: string[];
  eventType: string;
  state: string;
  detail?: unknown;
  notes?: string | null;
  performedAt: Date;
  staffId: string;
  bookingId?: string | null;
  /** When set, this event is a correction and that event is superseded by it. */
  supersedesId?: string | null;
}

/**
 * Append one event.
 *
 * The staff member is **declared, not inferred from the caller**: a receptionist
 * legitimately types what Dr. X did, and the spec's §10 question 2 — whether
 * only clinicians may write — is unsettled. So the clinical attribution is the
 * `staffId` in the body (validated to belong to this business) while *who
 * typed it* is the audit row the route writes. Conflating the two would make
 * the chart claim the receptionist placed the crown.
 */
export async function createToothEvent(input: CreateToothEventInput) {
  if (!isValidToothCode(input.toothCode)) {
    throw new DentalError(400, "VALIDATION_ERROR", "Not a valid FDI tooth code");
  }
  await assertPatientInBusiness(input.patientId, input.businessId);

  const staff = await prisma.staffMember.findFirst({
    where: { id: input.staffId, businessId: input.businessId },
    select: { id: true },
  });
  if (!staff) {
    throw new DentalError(400, "VALIDATION_ERROR", "Staff member not found in this business");
  }

  if (input.bookingId) {
    const booking = await prisma.booking.findFirst({
      where: { id: input.bookingId, businessId: input.businessId },
      select: { id: true },
    });
    if (!booking) {
      throw new DentalError(400, "VALIDATION_ERROR", "Booking not found in this business");
    }
  }

  // A correction and its target must be the same patient's, and the target must
  // not already be superseded — otherwise the chain forks and the fold would
  // have to guess which branch is current.
  if (input.supersedesId) {
    const target = await prisma.toothEvent.findFirst({
      where: { id: input.supersedesId, patientId: input.patientId },
      select: { id: true, supersededById: true },
    });
    if (!target) {
      throw new DentalError(404, "NOT_FOUND", "Event to supersede not found for this patient");
    }
    if (target.supersededById) {
      throw new DentalError(
        409,
        "ALREADY_SUPERSEDED",
        "That event has already been corrected; supersede the correction instead",
      );
    }
  }

  // One transaction, so a correction can never leave the new event written and
  // the old one still standing — which would double-count the tooth.
  return prisma.$transaction(async (tx) => {
    const created = await tx.toothEvent.create({
      data: {
        patientId: input.patientId,
        toothCode: input.toothCode,
        surfaces: input.surfaces,
        eventType: input.eventType as never,
        state: input.state as never,
        detail: (input.detail ?? undefined) as never,
        notes: input.notes ?? null,
        performedAt: input.performedAt,
        staffId: input.staffId,
        bookingId: input.bookingId ?? null,
      },
      select: EVENT_SELECT,
    });

    if (input.supersedesId) {
      await tx.toothEvent.update({
        where: { id: input.supersedesId },
        data: { supersededById: created.id },
      });
    }

    return created;
  });
}

export interface ListPatientsOptions {
  businessId: string;
  search?: string;
  take?: number;
}

/** Patients of a business, newest first. Scoped through `customer.businessId`. */
export async function listPatients({ businessId, search, take = 50 }: ListPatientsOptions) {
  return prisma.patient.findMany({
    where: {
      customer: { businessId },
      ...(search
        ? {
            OR: [
              { firstName: { contains: search, mode: "insensitive" as const } },
              { lastName: { contains: search, mode: "insensitive" as const } },
              { customer: { businessId, phone: { contains: search } } },
            ],
          }
        : {}),
    },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      dateOfBirth: true,
      isSelf: true,
      createdAt: true,
      customer: { select: { id: true, name: true, phone: true } },
    },
    orderBy: { createdAt: "desc" },
    take: Math.min(take, 200),
  });
}
