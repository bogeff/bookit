import { prisma } from "../lib/prisma";
import { sendSms } from "./notification.service";
import { formatMKTime, readServiceSnapshot } from "@bookit/utils";
import { webBaseUrl } from "../lib/cors";

// ─────────────────────────────────────────────────────────────────────────────
// Reminder queue worker.
//
// createBooking() has always enqueued a ReminderQueue row 24h before each
// appointment, and REMINDER_QUEUE_POLL_MINUTES has always been 5 — but nothing
// drained the queue, so no reminder had ever been sent. → FEAT-02
//
// Claim-then-send, not send-then-mark. `sentAt` is written first, with
// `sentAt: null` in the where clause, so two API instances polling the same
// queue cannot both take the same row. The cost is that a crash between the
// claim and the send drops that reminder; the alternative is texting a
// customer twice, which costs money and reads as a bug.
// ─────────────────────────────────────────────────────────────────────────────

// A ceiling on one pass so a backlog (after downtime, say) is worked through
// over several polls instead of opening hundreds of SMS requests at once.
export const REMINDER_BATCH_SIZE = 50;

export interface DrainResult {
  claimed: number;
  sent: number;
  skipped: number;
  failed: number;
}

export async function drainReminderQueue(now: Date = new Date()): Promise<DrainResult> {
  const due = await prisma.reminderQueue.findMany({
    where: { sentAt: null, sendAt: { lte: now } },
    orderBy: { sendAt: "asc" },
    take: REMINDER_BATCH_SIZE,
    include: {
      booking: {
        select: {
          id: true,
          status: true,
          startTime: true,
          customerPhone: true,
          bookingToken: true,
          serviceSnapshot: true,
          userId: true,
          business: { select: { name: true } },
        },
      },
    },
  });

  const result: DrainResult = { claimed: 0, sent: 0, skipped: 0, failed: 0 };

  for (const row of due) {
    const claimed = await prisma.reminderQueue.updateMany({
      where: { id: row.id, sentAt: null },
      data: { sentAt: new Date() },
    });
    // Another instance got there first.
    if (claimed.count === 0) continue;
    result.claimed++;

    const reason = await skipReason(row.booking);
    if (reason) {
      result.skipped++;
      continue;
    }

    const snapshot = readServiceSnapshot(row.booking.serviceSnapshot);
    const ok = await sendSms(row.booking.customerPhone, "BOOKING_REMINDER", {
      serviceName: snapshot.name,
      time: formatMKTime(row.booking.startTime),
      businessName: row.booking.business.name,
      cancelUrl: cancelUrlFor(row.booking.bookingToken),
    });

    if (ok) result.sent++;
    else result.failed++;
  }

  return result;
}

type QueuedBooking = {
  status: string;
  startTime: Date;
  customerPhone: string;
  userId: string | null;
};

/**
 * Reasons not to text someone about an appointment, in the order they matter.
 * Returns null when the reminder should go out.
 */
async function skipReason(booking: QueuedBooking): Promise<string | null> {
  if (booking.status === "cancelled") return "cancelled";
  if (booking.status === "completed") return "completed";
  if (!booking.customerPhone) return "no_phone";

  // After downtime the queue can hold rows whose appointment has already
  // happened. "Reminder: your appointment tomorrow" about yesterday is worse
  // than silence.
  if (booking.startTime < new Date()) return "in_the_past";

  // Registered customers can opt out. An unregistered one has no row, and the
  // schema default is true, so absence means send. → IMP-06
  if (booking.userId) {
    const prefs = await prisma.notificationPreference.findUnique({
      where: { userId: booking.userId },
      select: { reminderSms: true },
    });
    if (prefs && !prefs.reminderSms) return "opted_out";
  }

  return null;
}

function cancelUrlFor(token: string | null): string {
  return token ? `${webBaseUrl()}/cancel/${token}` : webBaseUrl();
}

// ── Scheduling ────────────────────────────────────────────────────────────────

let timer: ReturnType<typeof setInterval> | null = null;

/**
 * Start polling. In-process and per-instance, exactly like the onboarding SLA
 * timer — which is fine while the API runs as one container, and is the same
 * thing IMP-01 flags about the rate limiters. The claim-on-update above is
 * what keeps a second instance from doubling up in the meantime.
 */
export function startReminderWorker(pollMinutes: number): void {
  if (timer) return;

  // A non-positive interval switches the worker off: no immediate drain, no
  // timer, so nothing here wakes a scale-to-zero database.
  // → 2026-11-27-single-production-environment
  if (!(pollMinutes > 0)) return;

  const run = () =>
    drainReminderQueue()
      .then((r) => {
        if (r.claimed > 0) {
          console.log(
            `[reminders] claimed ${r.claimed} · sent ${r.sent} · skipped ${r.skipped} · failed ${r.failed}`
          );
        }
      })
      .catch((err) => console.error("[reminders] drain failed:", err));

  run();
  timer = setInterval(run, pollMinutes * 60 * 1000);
}

export function stopReminderWorker(): void {
  if (timer) clearInterval(timer);
  timer = null;
}
