import { describe, it, expect, vi, beforeEach } from "vitest";

const mockPrisma = vi.hoisted(() => {
  const self: Record<string, any> = {};
  self.$transaction = vi.fn((fn: any) => fn(self));
  self.patient = { findFirst: vi.fn(), findMany: vi.fn(), create: vi.fn() };
  self.toothEvent = { findMany: vi.fn(), create: vi.fn(), update: vi.fn(), findFirst: vi.fn() };
  self.staffMember = { findFirst: vi.fn() };
  self.booking = { findFirst: vi.fn() };
  self.customer = { findFirst: vi.fn(), upsert: vi.fn() };
  return self;
});

vi.mock("../lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("@bookit/db", () => ({ Prisma: {} }));

import {
  DentalError,
  assertPatientInBusiness,
  createToothEvent,
  getChart,
  getToothHistory,
  listPatients,
} from "./dental.service";

const BIZ = "biz-1";
const PATIENT = "pat-1";
const STAFF = "staff-1";

const patientRow = {
  id: PATIENT,
  firstName: "Ana",
  lastName: "Petrova",
  dateOfBirth: new Date("1990-04-02T00:00:00Z"),
  isSelf: true,
  customerId: "cust-1",
  customer: { id: "cust-1", name: "Ana Petrova", phone: "+38970123456", erasedAt: null },
};

function event(over: Record<string, unknown> = {}) {
  return {
    id: "ev-1",
    toothCode: "46",
    surfaces: ["O"],
    eventType: "filling",
    state: "done_here",
    notes: null,
    performedAt: new Date("2026-09-10T09:00:00Z"),
    recordedAt: new Date("2026-09-10T09:05:00Z"),
    staffId: STAFF,
    bookingId: null,
    supersededById: null,
    ...over,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mockPrisma.$transaction.mockImplementation((fn: any) => fn(mockPrisma));
  mockPrisma.patient.findFirst.mockResolvedValue(patientRow);
  mockPrisma.staffMember.findFirst.mockResolvedValue({ id: STAFF });
  mockPrisma.toothEvent.findMany.mockResolvedValue([]);
  mockPrisma.toothEvent.create.mockImplementation(({ data }: any) => ({
    ...event(),
    ...data,
    id: "ev-new",
  }));
});

// Tenant isolation here is a nested filter through `customer`, not a column on
// the patient — which is exactly why it is worth pinning. A clinic's patient
// surfacing at a salon is the failure this prevents.
describe("tenant scoping", () => {
  it("reaches the business through the customer relation", async () => {
    await assertPatientInBusiness(PATIENT, BIZ);
    expect(mockPrisma.patient.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: PATIENT, customer: { businessId: BIZ } },
      }),
    );
  });

  it("reports 404, not 403, for another business's patient", async () => {
    mockPrisma.patient.findFirst.mockResolvedValue(null);
    await expect(assertPatientInBusiness(PATIENT, "other-biz")).rejects.toMatchObject({
      status: 404,
      code: "NOT_FOUND",
    });
  });

  it("refuses to read a chart for a patient outside the business", async () => {
    mockPrisma.patient.findFirst.mockResolvedValue(null);
    await expect(getChart(PATIENT, "other-biz")).rejects.toBeInstanceOf(DentalError);
    // The events are never loaded — the scope check comes first.
    expect(mockPrisma.toothEvent.findMany).not.toHaveBeenCalled();
  });

  it("refuses to write an event for a patient outside the business", async () => {
    mockPrisma.patient.findFirst.mockResolvedValue(null);
    await expect(
      createToothEvent({
        patientId: PATIENT,
        businessId: "other-biz",
        toothCode: "46",
        surfaces: [],
        eventType: "filling",
        state: "done_here",
        performedAt: new Date(),
        staffId: STAFF,
      }),
    ).rejects.toMatchObject({ status: 404 });
    expect(mockPrisma.toothEvent.create).not.toHaveBeenCalled();
  });

  it("scopes a patient list through the customer too", async () => {
    mockPrisma.patient.findMany.mockResolvedValue([]);
    await listPatients({ businessId: BIZ });
    expect(mockPrisma.patient.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ customer: { businessId: BIZ } }),
      }),
    );
  });

  it("caps the patient page size however large a take is asked for", async () => {
    mockPrisma.patient.findMany.mockResolvedValue([]);
    await listPatients({ businessId: BIZ, take: 100_000 });
    expect(mockPrisma.patient.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ take: 200 }),
    );
  });
});

describe("getChart", () => {
  it("folds the patient's events into a chart", async () => {
    mockPrisma.toothEvent.findMany.mockResolvedValue([
      event({ toothCode: "46", state: "done_here" }),
      event({ id: "ev-2", toothCode: "11", eventType: "caries", state: "finding" }),
    ]);
    const { chart } = await getChart(PATIENT, BIZ);
    expect(Object.keys(chart.teeth).sort()).toEqual(["11", "46"]);
    expect(chart.counts).toEqual({ findings: 1, planned: 0, completed: 1 });
  });

  it("returns the patient alongside the chart, so the header can show age", async () => {
    const { patient } = await getChart(PATIENT, BIZ);
    expect(patient.dateOfBirth).toEqual(new Date("1990-04-02T00:00:00Z"));
  });

  // The whole reason the design is append-only. `asOf` cuts on `recordedAt` —
  // "what did we know that day" — so work typed later is genuinely absent.
  it("hides an event recorded after the cut-off, though performed before it", async () => {
    mockPrisma.toothEvent.findMany.mockResolvedValue([
      event({
        performedAt: new Date("2026-09-01T09:00:00Z"),
        recordedAt: new Date("2026-09-20T09:00:00Z"),
      }),
    ]);
    const asOf = new Date("2026-09-10T00:00:00Z");
    const { chart } = await getChart(PATIENT, BIZ, asOf);
    expect(chart.teeth["46"]).toBeUndefined();
    expect(chart.counts.completed).toBe(0);
  });

  it("echoes the cut-off back so a past chart can be labelled as one", async () => {
    const asOf = new Date("2026-09-10T00:00:00Z");
    const result = await getChart(PATIENT, BIZ, asOf);
    expect(result.asOf).toBe(asOf.toISOString());
    expect((await getChart(PATIENT, BIZ)).asOf).toBeNull();
  });
});

describe("getToothHistory", () => {
  it("refuses a code that is not valid FDI before touching the database", async () => {
    await expect(getToothHistory(PATIENT, BIZ, "99")).rejects.toMatchObject({
      status: 400,
      code: "VALIDATION_ERROR",
    });
    expect(mockPrisma.patient.findFirst).not.toHaveBeenCalled();
  });

  it("accepts a primary-dentition code", async () => {
    mockPrisma.toothEvent.findMany.mockResolvedValue([event({ toothCode: "61" })]);
    const result = await getToothHistory(PATIENT, BIZ, "61");
    expect(result.toothCode).toBe("61");
  });

  it("returns the history newest first", async () => {
    mockPrisma.toothEvent.findMany.mockResolvedValue([
      event({ id: "old", performedAt: new Date("2026-01-01T00:00:00Z") }),
      event({ id: "new", performedAt: new Date("2026-06-01T00:00:00Z") }),
    ]);
    const result = await getToothHistory(PATIENT, BIZ, "46");
    expect(result.events.map((e) => e.id)).toEqual(["new", "old"]);
  });

  // A reader who cannot see the correction cannot audit it. Superseded rows
  // stay in the history and are simply excluded from the fold.
  it("keeps a superseded event in the history while dropping it from the state", async () => {
    mockPrisma.toothEvent.findMany.mockResolvedValue([
      event({ id: "wrong", state: "done_here", supersededById: "right" }),
      event({ id: "right", state: "pre_existing" }),
    ]);
    const result = await getToothHistory(PATIENT, BIZ, "46");
    expect(result.events.map((e) => e.id).sort()).toEqual(["right", "wrong"]);
    expect(result.state.counts.completed).toBe(0);
  });

  it("names the tooth even when it has no events at all", async () => {
    mockPrisma.toothEvent.findMany.mockResolvedValue([]);
    const result = await getToothHistory(PATIENT, BIZ, "23");
    // foldTooth reads the code off the first event, so an empty list would
    // otherwise come back with "".
    expect(result.state.toothCode).toBe("23");
    expect(result.state.present).toBe(true);
  });
});

describe("createToothEvent", () => {
  const base = {
    patientId: PATIENT,
    businessId: BIZ,
    toothCode: "46",
    surfaces: ["O", "D"],
    eventType: "filling",
    state: "done_here",
    performedAt: new Date("2026-09-10T09:00:00Z"),
    staffId: STAFF,
  };

  it("writes the event", async () => {
    await createToothEvent(base);
    expect(mockPrisma.toothEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          patientId: PATIENT,
          toothCode: "46",
          surfaces: ["O", "D"],
          staffId: STAFF,
        }),
      }),
    );
  });

  it("refuses an invalid tooth code", async () => {
    await expect(createToothEvent({ ...base, toothCode: "19" })).rejects.toMatchObject({
      status: 400,
    });
    expect(mockPrisma.toothEvent.create).not.toHaveBeenCalled();
  });

  // Attribution is only meaningful if the staff member is real and is this
  // business's. A staffId from another clinic would put a stranger's name on
  // the chart.
  it("refuses a staff member from another business", async () => {
    mockPrisma.staffMember.findFirst.mockResolvedValue(null);
    await expect(createToothEvent(base)).rejects.toMatchObject({
      status: 400,
      code: "VALIDATION_ERROR",
    });
    expect(mockPrisma.staffMember.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: STAFF, businessId: BIZ } }),
    );
  });

  it("refuses a booking from another business", async () => {
    mockPrisma.booking.findFirst.mockResolvedValue(null);
    await expect(createToothEvent({ ...base, bookingId: "bk-x" })).rejects.toMatchObject({
      status: 400,
    });
  });

  it("links a booking that does belong to the business", async () => {
    mockPrisma.booking.findFirst.mockResolvedValue({ id: "bk-1" });
    await createToothEvent({ ...base, bookingId: "bk-1" });
    expect(mockPrisma.toothEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ bookingId: "bk-1" }) }),
    );
  });

  describe("corrections", () => {
    it("points the superseded event at the new one", async () => {
      mockPrisma.toothEvent.findFirst.mockResolvedValue({ id: "ev-old", supersededById: null });
      await createToothEvent({ ...base, supersedesId: "ev-old" });
      expect(mockPrisma.toothEvent.update).toHaveBeenCalledWith({
        where: { id: "ev-old" },
        data: { supersededById: "ev-new" },
      });
    });

    it("writes both halves in one transaction", async () => {
      mockPrisma.toothEvent.findFirst.mockResolvedValue({ id: "ev-old", supersededById: null });
      await createToothEvent({ ...base, supersedesId: "ev-old" });
      // Otherwise a failure between the two leaves the tooth counted twice.
      expect(mockPrisma.$transaction).toHaveBeenCalledOnce();
    });

    it("refuses to supersede another patient's event", async () => {
      mockPrisma.toothEvent.findFirst.mockResolvedValue(null);
      await expect(
        createToothEvent({ ...base, supersedesId: "ev-elsewhere" }),
      ).rejects.toMatchObject({ status: 404 });
      expect(mockPrisma.toothEvent.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "ev-elsewhere", patientId: PATIENT },
        }),
      );
    });

    // A forked chain would make the fold guess which branch is current.
    it("refuses to supersede an event that is already corrected", async () => {
      mockPrisma.toothEvent.findFirst.mockResolvedValue({
        id: "ev-old",
        supersededById: "ev-newer",
      });
      await expect(createToothEvent({ ...base, supersedesId: "ev-old" })).rejects.toMatchObject({
        status: 409,
        code: "ALREADY_SUPERSEDED",
      });
      expect(mockPrisma.toothEvent.create).not.toHaveBeenCalled();
    });

    it("never updates an event when no correction was asked for", async () => {
      await createToothEvent(base);
      expect(mockPrisma.toothEvent.update).not.toHaveBeenCalled();
    });
  });
});
