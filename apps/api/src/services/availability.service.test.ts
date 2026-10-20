import { describe, it, expect, vi, beforeEach } from "vitest";

const mockPrisma = vi.hoisted(() => {
  const self: Record<string, any> = {};
  self.service = { findFirst: vi.fn(), findMany: vi.fn() };
  self.businessHours = { findMany: vi.fn() };
  self.businessBreak = { findMany: vi.fn() };
  self.businessClosure = { findFirst: vi.fn() };
  self.staffMember = { findMany: vi.fn() };
  self.staffScheduleOverride = { findMany: vi.fn() };
  self.booking = { findMany: vi.fn() };
  return self;
});

vi.mock("../lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("@bookit/db", () => ({ Prisma: {} }));

// Stub generateSlots so we can inspect what it was called with rather than
// re-validating its behavior here (that's covered by @bookit/utils tests).
//
// The stub is typed: untyped, `() => []` made the return `never[]` and the
// argument tuple empty, so every mockReturnValueOnce and every read of
// mock.calls[0][0] was a `tsc --noEmit` error. → FIX-14
interface StubSlot {
  start: string;
  end: string;
  staffId: string;
  staffName: string;
  available?: boolean;
}
const generateSlotsMock = vi.hoisted(() =>
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  vi.fn((..._args: any[]): StubSlot[] => [])
);
vi.mock("@bookit/utils", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@bookit/utils")>();
  return { ...actual, generateSlots: generateSlotsMock };
});

import { getAvailability } from "./availability.service";

const BUSINESS_ID = "biz-1";
const SERVICE_ID = "svc-30";
const DATE = "2026-05-18"; // Monday
// A fixed clock, early on the morning of DATE (08:00 MK, before the 09:00 open).
// getAvailability now enforces the booking window and drops slots that have
// already started, so every call needs a "now" it can be relative to.
// -> IMP-04, IMP-05
const NOW = new Date(`${DATE}T06:00:00.000Z`);

function setUpHappyPath() {
  mockPrisma.businessHours.findMany.mockResolvedValue([
    { dayOfWeek: "MONDAY", openTime: "09:00", closeTime: "17:00" },
  ]);
  mockPrisma.businessBreak.findMany.mockResolvedValue([]);
  mockPrisma.businessClosure.findFirst.mockResolvedValue(null);
  mockPrisma.staffMember.findMany.mockResolvedValue([
    { id: "staff-1", firstName: "Alice", lastName: "A" },
  ]);
  mockPrisma.staffScheduleOverride.findMany.mockResolvedValue([]);
  mockPrisma.booking.findMany.mockResolvedValue([]);
}

describe("getAvailability — slot granularity", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setUpHappyPath();
  });

  it("uses the shortest active service duration as granularity", async () => {
    mockPrisma.service.findFirst.mockResolvedValue({
      id: SERVICE_ID, businessId: BUSINESS_ID, durationMinutes: 30, isActive: true,
    });
    mockPrisma.service.findMany.mockResolvedValue([
      { durationMinutes: 15 },
      { durationMinutes: 30 },
      { durationMinutes: 45 },
      { durationMinutes: 60 },
    ]);

    await getAvailability({ businessId: BUSINESS_ID, serviceId: SERVICE_ID, date: DATE }, NOW);

    expect(generateSlotsMock).toHaveBeenCalledTimes(1);
    const call = generateSlotsMock.mock.calls[0][0] as { slotIntervalMinutes: number; serviceDurationMinutes: number };
    expect(call.slotIntervalMinutes).toBe(15);
    expect(call.serviceDurationMinutes).toBe(30);
  });

  it("excludes services with durationMinutes=0 (custom-slot services) from the min query", async () => {
    // The Prisma query is filtered with `durationMinutes: { gt: 0 }` — assert
    // the call passed that filter, then confirm the min from the returned set.
    mockPrisma.service.findFirst.mockResolvedValue({
      id: SERVICE_ID, businessId: BUSINESS_ID, durationMinutes: 30, isActive: true,
    });
    mockPrisma.service.findMany.mockResolvedValue([
      { durationMinutes: 20 },
      { durationMinutes: 60 },
    ]);

    await getAvailability({ businessId: BUSINESS_ID, serviceId: SERVICE_ID, date: DATE }, NOW);

    const findManyCall = mockPrisma.service.findMany.mock.calls[0][0];
    expect(findManyCall.where).toMatchObject({
      businessId: BUSINESS_ID,
      isActive: true,
      durationMinutes: { gt: 0 },
    });
    const call = generateSlotsMock.mock.calls[0][0] as { slotIntervalMinutes: number };
    expect(call.slotIntervalMinutes).toBe(20);
  });

  it("falls back to the chosen service's duration when no qualifying services exist", async () => {
    mockPrisma.service.findFirst.mockResolvedValue({
      id: SERVICE_ID, businessId: BUSINESS_ID, durationMinutes: 45, isActive: true,
    });
    // E.g. business only has custom-slot services besides the chosen one
    mockPrisma.service.findMany.mockResolvedValue([]);

    await getAvailability({ businessId: BUSINESS_ID, serviceId: SERVICE_ID, date: DATE }, NOW);

    const call = generateSlotsMock.mock.calls[0][0] as { slotIntervalMinutes: number };
    expect(call.slotIntervalMinutes).toBe(45);
  });

  it("returns empty array when the service does not exist", async () => {
    mockPrisma.service.findFirst.mockResolvedValue(null);

    const result = await getAvailability({
      businessId: BUSINESS_ID, serviceId: "missing", date: DATE,
    });

    expect(result).toEqual([]);
    expect(generateSlotsMock).not.toHaveBeenCalled();
  });
});

// ─────────────────────────────────────────────────────────────────────
// Short-circuit paths and Prisma wiring edge cases. These cover branches
// where getAvailability must return [] without calling generateSlots, and
// where the Prisma query parameters matter.
// ─────────────────────────────────────────────────────────────────────
describe("getAvailability — short-circuit and wiring", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setUpHappyPath();
    mockPrisma.service.findFirst.mockResolvedValue({
      id: SERVICE_ID, businessId: BUSINESS_ID, durationMinutes: 30, isActive: true,
    });
    mockPrisma.service.findMany.mockResolvedValue([{ durationMinutes: 15 }]);
  });

  it("returns [] without calling generateSlots when the date is within a single-day closure", async () => {
    mockPrisma.businessClosure.findFirst.mockResolvedValue({
      id: "closure-1", businessId: BUSINESS_ID, date: new Date(`${DATE}T00:00:00Z`), endDate: null,
    });

    const result = await getAvailability({ businessId: BUSINESS_ID, serviceId: SERVICE_ID, date: DATE }, NOW);

    expect(result).toEqual([]);
    expect(generateSlotsMock).not.toHaveBeenCalled();
  });

  it("returns [] without calling generateSlots when the date falls inside a multi-day closure", async () => {
    mockPrisma.businessClosure.findFirst.mockResolvedValue({
      id: "closure-2",
      businessId: BUSINESS_ID,
      date: new Date("2026-05-15T00:00:00Z"),
      endDate: new Date("2026-05-20T00:00:00Z"),
    });

    const result = await getAvailability({ businessId: BUSINESS_ID, serviceId: SERVICE_ID, date: DATE }, NOW);
    expect(result).toEqual([]);
    expect(generateSlotsMock).not.toHaveBeenCalled();
  });

  it("returns [] without calling generateSlots when the business has no active staff", async () => {
    mockPrisma.staffMember.findMany.mockResolvedValue([]);

    const result = await getAvailability({ businessId: BUSINESS_ID, serviceId: SERVICE_ID, date: DATE }, NOW);

    expect(result).toEqual([]);
    expect(generateSlotsMock).not.toHaveBeenCalled();
  });

  it("filters cancelled bookings out of the findMany query", async () => {
    await getAvailability({ businessId: BUSINESS_ID, serviceId: SERVICE_ID, date: DATE }, NOW);

    const bookingFindManyCall = mockPrisma.booking.findMany.mock.calls[0][0];
    expect(bookingFindManyCall.where.status).toEqual({ notIn: ["cancelled"] });
  });

  it("narrows the staff query when a specific staffId is provided", async () => {
    await getAvailability({
      businessId: BUSINESS_ID, serviceId: SERVICE_ID, date: DATE, staffId: "staff-target",
    }, NOW);

    const staffCall = mockPrisma.staffMember.findMany.mock.calls[0][0];
    expect(staffCall.where).toMatchObject({
      businessId: BUSINESS_ID,
      isActive: true,
      id: "staff-target",
    });
  });

  it("does not pass an id filter to the staff query when staffId is omitted", async () => {
    await getAvailability({ businessId: BUSINESS_ID, serviceId: SERVICE_ID, date: DATE }, NOW);

    const staffCall = mockPrisma.staffMember.findMany.mock.calls[0][0];
    expect(staffCall.where).not.toHaveProperty("id");
    expect(staffCall.where).toMatchObject({ businessId: BUSINESS_ID, isActive: true });
  });

  it("maps staff names as 'firstName lastName' before passing to generateSlots", async () => {
    mockPrisma.staffMember.findMany.mockResolvedValue([
      { id: "staff-1", firstName: "Marko", lastName: "Petrov" },
      { id: "staff-2", firstName: "Ana", lastName: "Stojanovska" },
    ]);

    await getAvailability({ businessId: BUSINESS_ID, serviceId: SERVICE_ID, date: DATE }, NOW);

    const call = generateSlotsMock.mock.calls[0][0] as { staff: Array<{ id: string; name: string }> };
    expect(call.staff).toEqual([
      { id: "staff-1", name: "Marko Petrov" },
      { id: "staff-2", name: "Ana Stojanovska" },
    ]);
  });

  it("maps staff overrides — null openTime stays null (staff off)", async () => {
    mockPrisma.staffScheduleOverride.findMany.mockResolvedValue([
      { staffId: "staff-1", date: new Date(DATE), openTime: null, closeTime: null },
    ]);

    await getAvailability({ businessId: BUSINESS_ID, serviceId: SERVICE_ID, date: DATE }, NOW);

    const call = generateSlotsMock.mock.calls[0][0] as { staffOverrides: Array<{ openTime: string | null; closeTime: string | null }> };
    expect(call.staffOverrides[0].openTime).toBeNull();
    expect(call.staffOverrides[0].closeTime).toBeNull();
  });

  it("returns [] without crashing when generateSlots returns no slots (e.g. closed day-of-week)", async () => {
    // Empty businessHours → generateSlots returns [] internally; the wrapper
    // should pass through cleanly.
    mockPrisma.businessHours.findMany.mockResolvedValue([]);
    generateSlotsMock.mockReturnValueOnce([]);

    const result = await getAvailability({ businessId: BUSINESS_ID, serviceId: SERVICE_ID, date: DATE }, NOW);

    expect(result).toEqual([]);
    expect(generateSlotsMock).toHaveBeenCalledTimes(1);
  });
});

// ─────────────────────────────────────────────────────────────────────
// Disabled-slot merging: getAvailability synthesizes natural-grid entries
// with available:false for grid times that have no available staff. Past
// times are NOT filtered on the backend — that's the frontend's job.
// ─────────────────────────────────────────────────────────────────────
describe("getAvailability — disabled-slot merging", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setUpHappyPath();
    mockPrisma.service.findFirst.mockResolvedValue({
      id: SERVICE_ID, businessId: BUSINESS_ID, durationMinutes: 60, isActive: true,
    });
    mockPrisma.service.findMany.mockResolvedValue([{ durationMinutes: 60 }]);
  });

  it("marks available slots with available:true and emits disabled grid for the rest", async () => {
    // Business 09:00-17:00 (UTC equivalent in test runs at UTC offset 0 here).
    // Stub generateSlots to return one available slot at 10:00 — the merge
    // should produce 8 grid entries (9:00..16:00) with 10:00 available and the
    // other 7 disabled.
    generateSlotsMock.mockReturnValueOnce([
      {
        start: `${DATE}T10:00:00.000Z`,
        end: `${DATE}T11:00:00.000Z`,
        staffId: "staff-1",
        staffName: "Alice A",
      },
    ]);
    mockPrisma.businessHours.findMany.mockResolvedValue([
      // Use Skopje hours that translate to a round 09:00-17:00 UTC range
      // in May 2026 (CEST = UTC+2), so the assertions below use UTC times.
      { dayOfWeek: "MONDAY", openTime: "11:00", closeTime: "19:00" },
    ]);

    const result = await getAvailability({ businessId: BUSINESS_ID, serviceId: SERVICE_ID, date: DATE }, NOW);

    expect(result).toHaveLength(8);
    const available = result.find((s) => s.start === `${DATE}T10:00:00.000Z`);
    expect(available?.available).toBe(true);
    expect(available?.staffId).toBe("staff-1");

    const disabledStarts = result.filter((s) => s.available === false).map((s) => s.start);
    expect(disabledStarts).toEqual([
      `${DATE}T09:00:00.000Z`,
      `${DATE}T11:00:00.000Z`,
      `${DATE}T12:00:00.000Z`,
      `${DATE}T13:00:00.000Z`,
      `${DATE}T14:00:00.000Z`,
      `${DATE}T15:00:00.000Z`,
      `${DATE}T16:00:00.000Z`,
    ]);
    for (const slot of result.filter((s) => s.available === false)) {
      expect(slot.staffId).toBe("");
      expect(slot.staffName).toBe("");
    }
  });

  it("dedupes available slots so multi-staff same-time entries collapse to one", async () => {
    generateSlotsMock.mockReturnValueOnce([
      { start: `${DATE}T10:00:00.000Z`, end: `${DATE}T11:00:00.000Z`, staffId: "staff-1", staffName: "Alice A" },
      { start: `${DATE}T10:00:00.000Z`, end: `${DATE}T11:00:00.000Z`, staffId: "staff-2", staffName: "Bob B" },
    ]);
    mockPrisma.businessHours.findMany.mockResolvedValue([
      { dayOfWeek: "MONDAY", openTime: "11:00", closeTime: "19:00" },
    ]);

    const result = await getAvailability({ businessId: BUSINESS_ID, serviceId: SERVICE_ID, date: DATE }, NOW);

    const tenAm = result.filter((s) => s.start === `${DATE}T10:00:00.000Z`);
    expect(tenAm).toHaveLength(1);
    expect(tenAm[0].available).toBe(true);
    expect(tenAm[0].staffId).toBe("staff-1");
  });

  it("sorts the merged list strictly by start time", async () => {
    generateSlotsMock.mockReturnValueOnce([
      { start: `${DATE}T15:00:00.000Z`, end: `${DATE}T16:00:00.000Z`, staffId: "staff-1", staffName: "Alice A" },
      { start: `${DATE}T10:00:00.000Z`, end: `${DATE}T11:00:00.000Z`, staffId: "staff-1", staffName: "Alice A" },
    ]);
    mockPrisma.businessHours.findMany.mockResolvedValue([
      { dayOfWeek: "MONDAY", openTime: "11:00", closeTime: "19:00" },
    ]);

    const result = await getAvailability({ businessId: BUSINESS_ID, serviceId: SERVICE_ID, date: DATE }, NOW);

    const starts = result.map((s) => s.start);
    expect(starts).toEqual([...starts].sort());
  });

  it("does not synthesize grid entries past the close time when service won't fit", async () => {
    // 60-min service with close at 17:00 UTC → last valid grid slot starts at 16:00 UTC.
    generateSlotsMock.mockReturnValueOnce([]);
    mockPrisma.businessHours.findMany.mockResolvedValue([
      { dayOfWeek: "MONDAY", openTime: "11:00", closeTime: "19:00" },
    ]);

    const result = await getAvailability({ businessId: BUSINESS_ID, serviceId: SERVICE_ID, date: DATE }, NOW);

    const lastStart = result[result.length - 1]?.start;
    expect(lastStart).toBe(`${DATE}T16:00:00.000Z`);
    // No 16:30 or 17:00 entries — service wouldn't fit
    expect(result.some((s) => s.start === `${DATE}T16:30:00.000Z`)).toBe(false);
    expect(result.some((s) => s.start === `${DATE}T17:00:00.000Z`)).toBe(false);
  });

  it("returns [] on closure (no grid synthesized for closed-business days)", async () => {
    mockPrisma.businessClosure.findFirst.mockResolvedValue({
      id: "c", businessId: BUSINESS_ID, date: new Date(`${DATE}T00:00:00Z`), endDate: null,
    });

    const result = await getAvailability({ businessId: BUSINESS_ID, serviceId: SERVICE_ID, date: DATE }, NOW);

    expect(result).toEqual([]);
  });

  it("respects shorter granularity by emitting more grid slots", async () => {
    // 60-min service, but business has a 15-min service too → granularity 15.
    // Empty available means every grid slot is disabled. From 09:00 stepping
    // by 15 min while 60 fits: starts 09:00, 09:15, …, 16:00 → 29 slots.
    mockPrisma.service.findFirst.mockResolvedValue({
      id: SERVICE_ID, businessId: BUSINESS_ID, durationMinutes: 60, isActive: true,
    });
    mockPrisma.service.findMany.mockResolvedValue([
      { durationMinutes: 15 }, { durationMinutes: 60 },
    ]);
    generateSlotsMock.mockReturnValueOnce([]);
    mockPrisma.businessHours.findMany.mockResolvedValue([
      { dayOfWeek: "MONDAY", openTime: "09:00", closeTime: "17:00" },
    ]);

    const result = await getAvailability({ businessId: BUSINESS_ID, serviceId: SERVICE_ID, date: DATE }, NOW);

    expect(result).toHaveLength(29);
    expect(result.every((s) => s.available === false)).toBe(true);
  });
});

// ── IMP-03 · staff must be qualified for the service ──────────────────────────

describe("getAvailability — staff service qualification", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setUpHappyPath();
  });

  // StaffService has always recorded who can perform what; the engine ignored
  // it and offered every active staff member for every service.
  it("asks only for staff assigned to this service", async () => {
    await getAvailability({ businessId: BUSINESS_ID, serviceId: SERVICE_ID, date: DATE }, NOW);

    const staffCall = mockPrisma.staffMember.findMany.mock.calls[0][0];
    expect(staffCall.where).toMatchObject({
      businessId: BUSINESS_ID,
      isActive: true,
      staffServices: { some: { serviceId: SERVICE_ID } },
    });
  });

  it("still narrows by staffId on top of the qualification filter", async () => {
    await getAvailability(
      { businessId: BUSINESS_ID, serviceId: SERVICE_ID, date: DATE, staffId: "staff-1" },
      NOW
    );

    const staffCall = mockPrisma.staffMember.findMany.mock.calls[0][0];
    expect(staffCall.where).toMatchObject({
      id: "staff-1",
      staffServices: { some: { serviceId: SERVICE_ID } },
    });
  });

  // Consistent with the public profile, which already hides a service whose
  // staffServices list is empty.
  it("returns nothing when no staff is assigned to the service", async () => {
    mockPrisma.staffMember.findMany.mockResolvedValue([]);

    const result = await getAvailability(
      { businessId: BUSINESS_ID, serviceId: SERVICE_ID, date: DATE },
      NOW
    );

    expect(result).toEqual([]);
    expect(generateSlotsMock).not.toHaveBeenCalled();
  });
});

// ── IMP-04 · the booking window ───────────────────────────────────────────────

describe("getAvailability — booking window", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setUpHappyPath();
  });

  it("serves today", async () => {
    const result = await getAvailability(
      { businessId: BUSINESS_ID, serviceId: SERVICE_ID, date: DATE },
      NOW
    );
    expect(result.length).toBeGreaterThan(0);
  });

  it("refuses a date in the past without touching the database", async () => {
    const result = await getAvailability(
      { businessId: BUSINESS_ID, serviceId: SERVICE_ID, date: "2026-05-17" },
      NOW
    );

    expect(result).toEqual([]);
    expect(mockPrisma.service.findFirst).not.toHaveBeenCalled();
  });

  // MAX_ADVANCE_BOOKING_DAYS is 90; 2026-05-18 + 90 = 2026-08-16. That is a
  // Sunday and the fixture only opens on Mondays, so this asserts that the
  // window let the request through to the database rather than counting slots.
  it("serves the last day of the window", async () => {
    await getAvailability(
      { businessId: BUSINESS_ID, serviceId: SERVICE_ID, date: "2026-08-16" },
      NOW
    );
    expect(mockPrisma.service.findFirst).toHaveBeenCalled();
  });

  it("refuses the day after the window closes", async () => {
    const result = await getAvailability(
      { businessId: BUSINESS_ID, serviceId: SERVICE_ID, date: "2026-08-17" },
      NOW
    );

    expect(result).toEqual([]);
    expect(mockPrisma.service.findFirst).not.toHaveBeenCalled();
  });

  it("refuses a date years out", async () => {
    const result = await getAvailability(
      { businessId: BUSINESS_ID, serviceId: SERVICE_ID, date: "2030-01-01" },
      NOW
    );
    expect(result).toEqual([]);
  });
});

// ── IMP-05 · slots that have already started ──────────────────────────────────

describe("getAvailability — past slots", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setUpHappyPath();
  });

  // Business hours in the fixture are 09:00–17:00 UTC.
  const slotAt = (time: string) => ({
    start: `${DATE}T${time}:00.000Z`,
    end: `${DATE}T${time}:00.000Z`,
    staffId: "staff-1",
    staffName: "Ana S",
  });

  it("keeps every slot when the day has not started", async () => {
    generateSlotsMock.mockReturnValueOnce([slotAt("09:00"), slotAt("10:00")]);

    const result = await getAvailability(
      { businessId: BUSINESS_ID, serviceId: SERVICE_ID, date: DATE },
      NOW
    );

    const bookable = result.filter((s) => s.available);
    expect(bookable.map((s) => s.start)).toEqual([
      `${DATE}T09:00:00.000Z`,
      `${DATE}T10:00:00.000Z`,
    ]);
  });

  // Nothing used to stop a booking in the past: at 14:00 the engine still
  // offered this morning's 09:00.
  it("drops a slot that has already started", async () => {
    const midday = new Date(`${DATE}T12:00:00.000Z`);
    generateSlotsMock.mockReturnValueOnce([slotAt("09:00"), slotAt("14:00")]);

    const result = await getAvailability(
      { businessId: BUSINESS_ID, serviceId: SERVICE_ID, date: DATE },
      midday
    );

    const bookable = result.filter((s) => s.available);
    expect(bookable.map((s) => s.start)).toEqual([`${DATE}T14:00:00.000Z`]);
  });

  // Dropped from the *available* set, not removed — the merge re-adds them
  // disabled, so the customer sees the whole day with the morning greyed out
  // rather than a business that appears to open at 14:00.
  it("re-renders a past slot as disabled rather than hiding it", async () => {
    const midday = new Date(`${DATE}T12:00:00.000Z`);
    generateSlotsMock.mockReturnValueOnce([slotAt("09:00"), slotAt("14:00")]);

    const result = await getAvailability(
      { businessId: BUSINESS_ID, serviceId: SERVICE_ID, date: DATE },
      midday
    );

    const nine = result.find((s) => s.start === `${DATE}T09:00:00.000Z`);
    expect(nine).toBeDefined();
    expect(nine?.available).toBe(false);
  });

  it("leaves nothing bookable once the day is over", async () => {
    const evening = new Date(`${DATE}T20:00:00.000Z`);
    generateSlotsMock.mockReturnValueOnce([slotAt("09:00"), slotAt("16:00")]);

    const result = await getAvailability(
      { businessId: BUSINESS_ID, serviceId: SERVICE_ID, date: DATE },
      evening
    );

    expect(result.every((s) => s.available === false)).toBe(true);
  });
});

// ── FIX-04 · the day window is an MK day, not a UTC day ───────────────────────

describe("getAvailability — booking query window", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setUpHappyPath();
  });

  // Skopje is UTC+2 on this date, so the local day runs 22:00Z to 22:00Z.
  // The old query asked for T00:00:00Z–T23:59:59Z, a different 24 hours.
  it("queries the MK day, not the UTC day", async () => {
    await getAvailability({ businessId: BUSINESS_ID, serviceId: SERVICE_ID, date: DATE }, NOW);

    const where = mockPrisma.booking.findMany.mock.calls[0][0].where;
    expect(where.startTime.lt.toISOString()).toBe("2026-05-18T22:00:00.000Z");
    expect(where.endTime.gt.toISOString()).toBe("2026-05-17T22:00:00.000Z");
  });

  // Overlap, not containment: a booking that starts inside the day and runs
  // past midnight still occupies this day's slots, and `endTime <= dayEnd`
  // would have missed it.
  it("matches bookings by overlap rather than containment", async () => {
    await getAvailability({ businessId: BUSINESS_ID, serviceId: SERVICE_ID, date: DATE }, NOW);

    const where = mockPrisma.booking.findMany.mock.calls[0][0].where;
    expect(where.startTime).toHaveProperty("lt");
    expect(where.endTime).toHaveProperty("gt");
    expect(where.startTime).not.toHaveProperty("gte");
    expect(where.endTime).not.toHaveProperty("lte");
  });
});
