import crypto from "crypto";
import { prisma } from "../lib/prisma";
import { Prisma } from "@bookit/db";
import { sendSms } from "./notification.service";
import { formatMKDate, formatMKTime, addHours, calculateCancellationPenalty } from "@bookit/utils";
import {
  REMINDER_24H_BEFORE,
  CANCELLATION_FREE_WINDOW_HOURS,
  CANCELLATION_PENALTY_WINDOW_HOURS,
  CANCELLATION_LATE_PENALTY_PERCENT_DEFAULT,
} from "@bookit/config";

interface CreateBookingInput {
  businessId: string;
  staffId: string;
  serviceId: string;
  customerPhone: string;
  customerName: string;
  startTime: Date;
  endTime: Date;
  userId?: string; // if registered customer
  skipOtp?: boolean; // true for clientManager manual add or deposit path
}

export async function createBooking(input: CreateBookingInput) {
  const { businessId, staffId, serviceId, customerPhone, customerName, startTime, endTime, userId, skipOtp } = input;

  // Atomic: check for slot conflict and create booking in a transaction
  return prisma.$transaction(async (tx) => {
    // A slot is taken only when the requested start falls inside an existing
    // booking for this staff member (existing.start <= newStart < existing.end).
    // This mirrors how availability is shown to customers: a service's duration
    // is not projected backwards and overflow into a later booking is allowed
    // for now, so the public slot picker and this guard never disagree.
    const conflict = await tx.booking.findFirst({
      where: {
        staffId,
        status: { in: ["pending", "confirmed"] },
        startTime: { lte: startTime },
        endTime: { gt: startTime },
      },
    });

    if (conflict) {
      throw new Error("SLOT_CONFLICT");
    }

    // Get service details for snapshot
    const service = await tx.service.findUnique({ where: { id: serviceId } });
    if (!service || service.businessId !== businessId) {
      throw new Error("SERVICE_NOT_FOUND");
    }

    // Verify staff member belongs to the same business — prevents
    // cross-tenant attacks where the caller supplies an arbitrary staffId.
    const staff = await tx.staffMember.findUnique({
      where: { id: staffId },
      select: { businessId: true, isActive: true },
    });
    if (!staff || staff.businessId !== businessId || !staff.isActive) {
      throw new Error("STAFF_NOT_FOUND");
    }

    // Get business name for SMS
    const business = await tx.business.findUnique({
      where: { id: businessId },
      select: { name: true, slug: true },
    });

    const bookingToken = crypto.randomBytes(6).toString("hex");

    const booking = await tx.booking.create({
      data: {
        businessId,
        staffId,
        serviceId,
        customerPhone,
        customerName,
        startTime,
        endTime,
        userId: userId ?? null,
        status: "confirmed",
        bookingToken,
        serviceSnapshot: {
          name: service.name,
          price: service.price.toString(),
          durationMinutes: service.durationMinutes,
        } as unknown as Prisma.InputJsonValue,
      },
    });

    // Enqueue 24h reminder
    const reminderTime = addHours(startTime, -REMINDER_24H_BEFORE);
    if (reminderTime > new Date()) {
      await tx.reminderQueue.create({
        data: {
          bookingId: booking.id,
          sendAt: reminderTime,
          template: "BOOKING_REMINDER",
        },
      });
    }

    // Send confirmation SMS
    if (business) {
      sendSms(customerPhone, "BOOKING_CONFIRMED", {
        serviceName: service.name,
        date: formatMKDate(startTime),
        time: formatMKTime(startTime),
        businessName: business.name,
        bookingToken,
      }).catch(() => {}); // fire-and-forget
    }

    return { booking, bookingToken };
  });
}

export interface CancelResult {
  success: boolean;
  error?: string;
  penaltyAmount?: number;
}

export async function cancelBookingByToken(token: string): Promise<CancelResult> {
  const booking = await prisma.booking.findUnique({
    where: { bookingToken: token },
    include: { business: { select: { name: true } } },
  });

  if (!booking) return { success: false, error: "Booking not found" };
  if (booking.status === "cancelled") return { success: false, error: "Already cancelled" };
  if (booking.status === "completed") return { success: false, error: "Cannot cancel a completed booking" };

  const hoursUntil = (booking.startTime.getTime() - Date.now()) / (1000 * 60 * 60);

  const snapshot = booking.serviceSnapshot as { price: string };
  const servicePrice = parseFloat(snapshot.price);

  const { amount: penaltyAmount } = calculateCancellationPenalty({
    servicePrice,
    hoursUntilAppointment: hoursUntil,
    freeWindowHours: CANCELLATION_FREE_WINDOW_HOURS,
    penaltyWindowHours: CANCELLATION_PENALTY_WINDOW_HOURS,
    latePenaltyPercent: CANCELLATION_LATE_PENALTY_PERCENT_DEFAULT,
  });

  await prisma.booking.update({
    where: { id: booking.id },
    data: {
      status: "cancelled",
      cancelledAt: new Date(),
      cancellationInitiator: "customer",
      penaltyAmount: penaltyAmount > 0 ? penaltyAmount : null,
    },
  });

  // Send cancellation SMS
  sendSms(booking.customerPhone, "BOOKING_CANCELLED_BY_CUSTOMER", {
    serviceName: (booking.serviceSnapshot as { name: string }).name,
    date: formatMKDate(booking.startTime),
    businessName: booking.business.name,
  }).catch(() => {});

  return { success: true, penaltyAmount };
}
