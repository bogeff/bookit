import { describe, it, expect } from "vitest";
import {
  formatBookedAt,
  formatDateMK,
  formatMKD,
  buildStaffMap,
  formatPhone,
  generateRecurringDates,
  generateTimeSlots,
  mapBooking,
  normalizeId,
  sortAppointments,
  todayIso,
  type Appointment,
  type WorkingHours,
} from "./appointments";

describe("mapBooking", () => {
  const base = {
    id: "b1",
    customerName: "Јована Костовска",
    customerPhone: "+38970220118",
    startTime: "2026-12-02T08:30:00.000Z",
    serviceId: "s1",
    service: { id: "s1", name: "Шишање и брада" },
    staffId: "st1",
    createdAt: "2026-11-30T10:00:00.000Z",
    status: "confirmed",
    serviceSnapshot: { name: "Шишање и брада", price: 550, durationMinutes: 45 },
  };

  it("renders the instant in the business's zone, not the host's", () => {
    // 08:30 UTC on 2 Dec is 09:30 in Europe/Skopje (UTC+1). A host-zone
    // conversion is the FIX-05 / FIX-22 bug class and is invisible under TZ=UTC.
    const appt = mapBooking(base);
    expect(appt.date).toBe("2026-12-02");
    expect(appt.time).toBe("09:30");
  });

  it("crosses the date boundary in Skopje, not in UTC", () => {
    const appt = mapBooking({ ...base, startTime: "2026-12-02T23:30:00.000Z" });
    expect(appt.date).toBe("2026-12-03");
    expect(appt.time).toBe("00:30");
  });

  it("resolves the staff name through the map", () => {
    const appt = mapBooking(base, { st1: "Елена Николовска" });
    expect(appt.staffName).toBe("Елена Николовска");
  });

  it("leaves the staff name empty when the id is unknown", () => {
    expect(mapBooking(base).staffName).toBe("");
  });

  it("counts a deposit only once its payment completed", () => {
    expect(mapBooking({ ...base, payment: { status: "completed", amount: 110 } }).depositAmount).toBe(110);
    expect(mapBooking({ ...base, payment: { status: "pending", amount: 110 } }).depositAmount).toBeNull();
    expect(mapBooking({ ...base, payment: { status: "failed", amount: 110 } }).depositAmount).toBeNull();
    expect(mapBooking(base).depositAmount).toBeNull();
  });

  it("unwraps a Prisma Decimal deposit", () => {
    const amount = { toNumber: () => 110 };
    expect(mapBooking({ ...base, payment: { status: "completed", amount } }).depositAmount).toBe(110);
  });

  it("has no price when the booking carries no snapshot", () => {
    expect(mapBooking({ ...base, serviceSnapshot: null }).servicePrice).toBeNull();
  });

  it("prefers the live service name over the snapshot", () => {
    const appt = mapBooking({ ...base, service: { id: "s1", name: "Renamed" } });
    expect(appt.service).toBe("Renamed");
  });

  it("falls back to the snapshot name when the service is gone", () => {
    const appt = mapBooking({ ...base, service: undefined });
    expect(appt.service).toBe("Шишање и брада");
  });

  it("marks a booking recurring only when it has a group", () => {
    expect(mapBooking(base).isRecurring).toBe(false);
    expect(mapBooking({ ...base, recurringGroupId: "g1" }).isRecurring).toBe(true);
  });

  it("defaults a missing status to confirmed", () => {
    expect(mapBooking({ ...base, status: undefined }).status).toBe("confirmed");
  });
});

describe("generateTimeSlots", () => {
  const hours: Record<string, WorkingHours> = {
    wednesday: { isOpen: true, from: "09:00", to: "11:00" },
    sunday: { isOpen: false, from: "00:00", to: "00:00" },
  };

  it("steps the open day in half hours, excluding the closing time", () => {
    // 2026-12-02 is a Wednesday.
    expect(generateTimeSlots("2026-12-02", hours)).toEqual(["09:00", "09:30", "10:00", "10:30"]);
  });

  it("gives a closed day no slots", () => {
    expect(generateTimeSlots("2026-12-06", hours)).toEqual([]);
  });

  it("gives an unconfigured day no slots", () => {
    expect(generateTimeSlots("2026-12-03", hours)).toEqual([]);
  });

  it("returns nothing without a date", () => {
    expect(generateTimeSlots("", hours)).toEqual([]);
  });
});

describe("generateRecurringDates", () => {
  it("steps weekly up to and including the end date", () => {
    expect(generateRecurringDates("2026-12-02", "weekly", "2026-12-23")).toEqual([
      "2026-12-02", "2026-12-09", "2026-12-16", "2026-12-23",
    ]);
  });

  it("steps fortnightly", () => {
    expect(generateRecurringDates("2026-12-02", "biweekly", "2026-12-30")).toEqual([
      "2026-12-02", "2026-12-16", "2026-12-30",
    ]);
  });

  it("steps monthly", () => {
    expect(generateRecurringDates("2026-12-02", "monthly", "2027-02-02")).toEqual([
      "2026-12-02", "2027-01-02", "2027-02-02",
    ]);
  });

  it("returns the start alone when there is no end", () => {
    expect(generateRecurringDates("2026-12-02", "weekly", "")).toEqual(["2026-12-02"]);
  });
});

describe("sortAppointments", () => {
  const a = (id: string, createdAt: string, date: string) =>
    ({ id, createdAt, date } as Appointment);

  it("puts the most recently booked first", () => {
    const out = sortAppointments([
      a("old", "2026-11-01T00:00:00Z", "2026-12-10"),
      a("new", "2026-11-30T00:00:00Z", "2026-12-05"),
    ]);
    expect(out.map((x) => x.id)).toEqual(["new", "old"]);
  });

  it("breaks a tie on the appointment date", () => {
    const out = sortAppointments([
      a("later", "2026-11-30T00:00:00Z", "2026-12-10"),
      a("sooner", "2026-11-30T00:00:00Z", "2026-12-05"),
    ]);
    expect(out.map((x) => x.id)).toEqual(["sooner", "later"]);
  });

  it("does not mutate its input", () => {
    const input = [a("x", "2026-11-01T00:00:00Z", "2026-12-10"), a("y", "2026-11-30T00:00:00Z", "2026-12-05")];
    const copy = [...input];
    sortAppointments(input);
    expect(input).toEqual(copy);
  });
});

describe("formatPhone", () => {
  it("groups a Macedonian number", () => {
    expect(formatPhone("+38970220118")).toBe("+389 70 220 118");
  });

  it("leaves anything else alone", () => {
    expect(formatPhone("+4479000000")).toBe("+4479000000");
    expect(formatPhone("")).toBe("");
  });
});

describe("buildStaffMap", () => {
  it("maps ids to full names", () => {
    expect(buildStaffMap([{ id: "a", firstName: "Елена", lastName: "Николовска" }])).toEqual({
      a: "Елена Николовска",
    });
  });

  it("is empty for an empty list", () => {
    expect(buildStaffMap([])).toEqual({});
  });
});

describe("normalizeId", () => {
  it("strips dashes and folds case, so a pasted booking code matches", () => {
    expect(normalizeId("K7P-4QX")).toBe("k7p4qx");
  });
});

describe("todayIso", () => {
  it("is a zero-padded ISO date", () => {
    expect(todayIso()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe("formatBookedAt", () => {
  it("renders the booking time in the business's zone", () => {
    expect(formatBookedAt("2026-11-30T10:00:00.000Z")).toBe("30/11/2026, 11:00");
  });

  it("gives an em dash for a missing or unparseable value", () => {
    expect(formatBookedAt(null)).toBe("—");
    expect(formatBookedAt(undefined)).toBe("—");
    expect(formatBookedAt("")).toBe("—");
    expect(formatBookedAt("not a date")).toBe("—");
  });
});

describe("formatDateMK", () => {
  it("gives day and date without the year", () => {
    // 2026-12-02 is a Wednesday.
    expect(formatDateMK("2026-12-02")).toBe("Сре, 2 Дек");
  });
});

describe("formatMKD", () => {
  it("writes the amount with a thousands separator", () => {
    expect(formatMKD(1800)).toBe("1,800 MKD");
    expect(formatMKD(0)).toBe("0 MKD");
  });
});
