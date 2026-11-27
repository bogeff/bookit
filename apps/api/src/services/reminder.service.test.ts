import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const mockPrisma = vi.hoisted(() => {
  const self: Record<string, any> = {};
  self.reminderQueue = { findMany: vi.fn(), updateMany: vi.fn() };
  self.notificationPreference = { findUnique: vi.fn() };
  return self;
});

vi.mock("../lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("@bookit/db", () => ({ Prisma: {} }));

const sendSms = vi.hoisted(() => vi.fn().mockResolvedValue(true));
vi.mock("./notification.service", () => ({ sendSms }));

import {
  drainReminderQueue,
  startReminderWorker,
  stopReminderWorker,
  REMINDER_BATCH_SIZE,
} from "./reminder.service";

const HOUR = 60 * 60 * 1000;

function queueRow(overrides: Record<string, any> = {}) {
  const { booking: bookingOverrides, ...rowOverrides } = overrides;
  return {
    id: "q-1",
    sendAt: new Date(Date.now() - 60_000),
    sentAt: null,
    template: "BOOKING_REMINDER",
    booking: {
      id: "b-1",
      status: "confirmed",
      startTime: new Date(Date.now() + 24 * HOUR),
      customerPhone: "+38970111222",
      bookingToken: "tok-abc",
      serviceSnapshot: { name: "Шишање", price: 500, durationMinutes: 30 },
      userId: null,
      business: { name: "Студио Лина" },
      ...(bookingOverrides ?? {}),
    },
    ...rowOverrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mockPrisma.reminderQueue.updateMany.mockResolvedValue({ count: 1 });
  mockPrisma.notificationPreference.findUnique.mockResolvedValue(null);
  sendSms.mockResolvedValue(true);
  process.env.WEB_BASE_URL = "https://calendra.mk";
});

afterEach(() => {
  stopReminderWorker();
  delete process.env.WEB_BASE_URL;
});

// ── Selection ─────────────────────────────────────────────────────────────────

describe("drainReminderQueue — what it picks up", () => {
  it("asks only for unsent rows that are due", async () => {
    mockPrisma.reminderQueue.findMany.mockResolvedValue([]);
    const now = new Date("2026-10-20T12:00:00.000Z");

    await drainReminderQueue(now);

    const args = mockPrisma.reminderQueue.findMany.mock.calls[0][0];
    expect(args.where).toEqual({ sentAt: null, sendAt: { lte: now } });
    expect(args.orderBy).toEqual({ sendAt: "asc" });
  });

  it("caps a pass so a backlog is worked through over several polls", async () => {
    mockPrisma.reminderQueue.findMany.mockResolvedValue([]);
    await drainReminderQueue();
    expect(mockPrisma.reminderQueue.findMany.mock.calls[0][0].take).toBe(REMINDER_BATCH_SIZE);
  });

  it("reports an empty pass without sending anything", async () => {
    mockPrisma.reminderQueue.findMany.mockResolvedValue([]);
    expect(await drainReminderQueue()).toEqual({ claimed: 0, sent: 0, skipped: 0, failed: 0 });
    expect(sendSms).not.toHaveBeenCalled();
  });
});

// ── Sending ───────────────────────────────────────────────────────────────────

describe("drainReminderQueue — sending", () => {
  it("sends the reminder and reports it", async () => {
    mockPrisma.reminderQueue.findMany.mockResolvedValue([queueRow()]);

    expect(await drainReminderQueue()).toEqual({ claimed: 1, sent: 1, skipped: 0, failed: 0 });
    expect(sendSms).toHaveBeenCalledTimes(1);
  });

  it("fills the template with the service, time, business and cancel link", async () => {
    mockPrisma.reminderQueue.findMany.mockResolvedValue([queueRow()]);

    await drainReminderQueue();

    const [phone, template, vars] = sendSms.mock.calls[0];
    expect(phone).toBe("+38970111222");
    expect(template).toBe("BOOKING_REMINDER");
    expect(vars.serviceName).toBe("Шишање");
    expect(vars.businessName).toBe("Студио Лина");
    expect(vars.cancelUrl).toBe("https://calendra.mk/cancel/tok-abc");
    expect(vars.time).toMatch(/^\d{2}:\d{2}$/);
  });

  // DISC-03 left string prices in older rows; the reminder reads the snapshot
  // through the shared reader, so a legacy row still names the service.
  it("reads a legacy snapshot", async () => {
    mockPrisma.reminderQueue.findMany.mockResolvedValue([
      queueRow({ booking: { serviceSnapshot: { name: "Боење", price: "2000", durationMinutes: 90 } } }),
    ]);

    await drainReminderQueue();

    expect(sendSms.mock.calls[0][2].serviceName).toBe("Боење");
  });

  it("falls back to the site root when a booking has no token", async () => {
    mockPrisma.reminderQueue.findMany.mockResolvedValue([
      queueRow({ booking: { bookingToken: null } }),
    ]);

    await drainReminderQueue();

    expect(sendSms.mock.calls[0][2].cancelUrl).toBe("https://calendra.mk");
  });

  it("counts a failed send separately from a successful one", async () => {
    mockPrisma.reminderQueue.findMany.mockResolvedValue([queueRow()]);
    sendSms.mockResolvedValue(false);

    expect(await drainReminderQueue()).toEqual({ claimed: 1, sent: 0, skipped: 0, failed: 1 });
  });
});

// ── Claiming ──────────────────────────────────────────────────────────────────

describe("drainReminderQueue — claiming", () => {
  it("marks the row sent before sending, conditional on it still being unsent", async () => {
    mockPrisma.reminderQueue.findMany.mockResolvedValue([queueRow()]);

    await drainReminderQueue();

    expect(mockPrisma.reminderQueue.updateMany).toHaveBeenCalledWith({
      where: { id: "q-1", sentAt: null },
      data: { sentAt: expect.any(Date) },
    });
  });

  // Two instances poll the same queue. The loser's conditional update matches
  // nothing, and it must not text the customer a second time.
  it("does not send when another instance already claimed the row", async () => {
    mockPrisma.reminderQueue.findMany.mockResolvedValue([queueRow()]);
    mockPrisma.reminderQueue.updateMany.mockResolvedValue({ count: 0 });

    expect(await drainReminderQueue()).toEqual({ claimed: 0, sent: 0, skipped: 0, failed: 0 });
    expect(sendSms).not.toHaveBeenCalled();
  });

  // A row is claimed even when it turns out to be unsendable, so a cancelled
  // booking's reminder is not re-read on every poll forever.
  it("still claims a row it then skips", async () => {
    mockPrisma.reminderQueue.findMany.mockResolvedValue([
      queueRow({ booking: { status: "cancelled" } }),
    ]);

    expect(await drainReminderQueue()).toEqual({ claimed: 1, sent: 0, skipped: 1, failed: 0 });
    expect(mockPrisma.reminderQueue.updateMany).toHaveBeenCalledTimes(1);
  });
});

// ── Skips ─────────────────────────────────────────────────────────────────────

describe("drainReminderQueue — who does not get a text", () => {
  it.each([["cancelled"], ["completed"]])("skips a %s booking", async (status) => {
    mockPrisma.reminderQueue.findMany.mockResolvedValue([queueRow({ booking: { status } })]);

    expect((await drainReminderQueue()).skipped).toBe(1);
    expect(sendSms).not.toHaveBeenCalled();
  });

  // After downtime the queue holds rows whose appointment already happened.
  // "Reminder: your appointment tomorrow" about yesterday is worse than silence.
  it("skips an appointment that has already passed", async () => {
    mockPrisma.reminderQueue.findMany.mockResolvedValue([
      queueRow({ booking: { startTime: new Date(Date.now() - HOUR) } }),
    ]);

    expect((await drainReminderQueue()).skipped).toBe(1);
    expect(sendSms).not.toHaveBeenCalled();
  });

  it("skips a booking with no phone number", async () => {
    mockPrisma.reminderQueue.findMany.mockResolvedValue([
      queueRow({ booking: { customerPhone: "" } }),
    ]);

    expect((await drainReminderQueue()).skipped).toBe(1);
    expect(sendSms).not.toHaveBeenCalled();
  });

  // IMP-06: the preference table existed but no send path consulted it.
  it("honours a registered customer's reminder opt-out", async () => {
    mockPrisma.reminderQueue.findMany.mockResolvedValue([
      queueRow({ booking: { userId: "user-1" } }),
    ]);
    mockPrisma.notificationPreference.findUnique.mockResolvedValue({ reminderSms: false });

    expect((await drainReminderQueue()).skipped).toBe(1);
    expect(sendSms).not.toHaveBeenCalled();
  });

  it("sends to a registered customer who has not opted out", async () => {
    mockPrisma.reminderQueue.findMany.mockResolvedValue([
      queueRow({ booking: { userId: "user-1" } }),
    ]);
    mockPrisma.notificationPreference.findUnique.mockResolvedValue({ reminderSms: true });

    expect((await drainReminderQueue()).sent).toBe(1);
  });

  // Unregistered customers have no preference row, and the column defaults to
  // true — absence means send, not suppress.
  it("sends when a registered customer has no preference row", async () => {
    mockPrisma.reminderQueue.findMany.mockResolvedValue([
      queueRow({ booking: { userId: "user-1" } }),
    ]);
    mockPrisma.notificationPreference.findUnique.mockResolvedValue(null);

    expect((await drainReminderQueue()).sent).toBe(1);
  });

  it("does not look up preferences for an unregistered customer", async () => {
    mockPrisma.reminderQueue.findMany.mockResolvedValue([queueRow()]);

    await drainReminderQueue();

    expect(mockPrisma.notificationPreference.findUnique).not.toHaveBeenCalled();
  });
});

// ── Batching ──────────────────────────────────────────────────────────────────

describe("drainReminderQueue — several rows", () => {
  it("processes each row and tallies the outcomes", async () => {
    mockPrisma.reminderQueue.findMany.mockResolvedValue([
      queueRow({ id: "q-1" }),
      queueRow({ id: "q-2", booking: { status: "cancelled" } }),
      queueRow({ id: "q-3" }),
    ]);
    sendSms.mockResolvedValueOnce(true).mockResolvedValueOnce(false);

    expect(await drainReminderQueue()).toEqual({ claimed: 3, sent: 1, skipped: 1, failed: 1 });
  });
});

// ── Scheduling ────────────────────────────────────────────────────────────────

describe("startReminderWorker", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mockPrisma.reminderQueue.findMany.mockResolvedValue([]);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("drains once immediately and then on the interval", async () => {
    startReminderWorker(5);
    expect(mockPrisma.reminderQueue.findMany).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(5 * 60 * 1000);
    expect(mockPrisma.reminderQueue.findMany).toHaveBeenCalledTimes(2);

    await vi.advanceTimersByTimeAsync(5 * 60 * 1000);
    expect(mockPrisma.reminderQueue.findMany).toHaveBeenCalledTimes(3);
  });

  it("does not start, or touch the database, when the interval is 0", async () => {
    startReminderWorker(0);

    await vi.advanceTimersByTimeAsync(60 * 60 * 1000);

    expect(mockPrisma.reminderQueue.findMany).not.toHaveBeenCalled();
  });

  it("does not start on a negative interval", async () => {
    startReminderWorker(-5);

    await vi.advanceTimersByTimeAsync(60 * 60 * 1000);

    expect(mockPrisma.reminderQueue.findMany).not.toHaveBeenCalled();
  });

  it("is idempotent — a second start does not double the polling", async () => {
    startReminderWorker(5);
    startReminderWorker(5);

    await vi.advanceTimersByTimeAsync(5 * 60 * 1000);

    expect(mockPrisma.reminderQueue.findMany).toHaveBeenCalledTimes(2);
  });

  it("stops polling after stopReminderWorker", async () => {
    startReminderWorker(5);
    stopReminderWorker();

    await vi.advanceTimersByTimeAsync(20 * 60 * 1000);

    expect(mockPrisma.reminderQueue.findMany).toHaveBeenCalledTimes(1);
  });

  // A failing drain must not kill the timer — the next poll should still run.
  it("keeps polling after a drain throws", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    mockPrisma.reminderQueue.findMany.mockRejectedValue(new Error("db down"));

    startReminderWorker(5);
    await vi.advanceTimersByTimeAsync(5 * 60 * 1000);

    expect(mockPrisma.reminderQueue.findMany).toHaveBeenCalledTimes(2);
    err.mockRestore();
  });
});
