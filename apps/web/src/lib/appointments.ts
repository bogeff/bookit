import { readServiceSnapshot } from "@bookit/utils";

/**
 * The client portal's appointment layer, in one place.
 *
 * `business/appointments` and `business/bookings` are two generations of the
 * same screen and carried byte-identical copies of every type, constant and
 * helper below — two files to change for one behaviour, and a user who reached
 * both saw two different answers to "my appointments". The duplication is what
 * DISC-30 is about; this module is where it stops.
 *
 * → Backlog DISC-30, design handoff §9 F-3
 */

export interface Service {
  id: string;
  name: string;
  durationMinutes: number;
}

export interface StaffMember {
  id: string;
  firstName: string;
  lastName: string;
}

export interface WorkingHours {
  isOpen: boolean;
  from: string;
  to: string;
}

export interface ClosureRecord {
  /** YYYY-MM-DD, inclusive. */
  date: string;
  endDate: string;
}

export interface Appointment {
  id: string;
  customer: string;
  customerPhone: string;
  /** YYYY-MM-DD in Europe/Skopje. */
  date: string;
  /** HH:MM in Europe/Skopje. */
  time: string;
  service: string;
  serviceId: string;
  servicePrice: number | null;
  depositAmount: number | null;
  staffId: string;
  staffName: string;
  notes: string;
  isPast: boolean;
  createdAt: string;
  status: string;
  bookingToken: string | null;
  isRecurring: boolean;
  cancellationInitiator: string | null;
}

export interface ApptForm {
  customer: string;
  customerPhone: string;
  serviceId: string;
  staffId: string;
  date: string;
  time: string;
  notes: string;
}

export interface Recurring {
  enabled: boolean;
  frequency: "weekly" | "biweekly" | "monthly";
  until: string;
}

export const EMPTY_FORM: ApptForm = {
  customer: "",
  customerPhone: "",
  serviceId: "",
  staffId: "",
  date: "",
  time: "",
  notes: "",
};

export const EMPTY_RECURRING: Recurring = { enabled: false, frequency: "weekly", until: "" };

// Macedonian abbreviations. They are NOT translated, so a portal in English or
// Albanian still shows Macedonian day and month names. → Backlog IMP-42
export const DOW = ["Нед", "Пон", "Вт", "Сре", "Чет", "Пет", "Саб"];
export const MON = ["Јан", "Фев", "Мар", "Апр", "Мај", "Јун", "Јул", "Авг", "Сеп", "Окт", "Ное", "Дек"];
export const DAY_KEYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

/** Everything the portal shows is in the business's own zone, never the host's. */
const MK_TIME_FMT = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Europe/Skopje",
});
const MK_DATE_FMT = new Intl.DateTimeFormat("en-CA", {
  year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Europe/Skopje",
});

const MK_DATETIME_FMT = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit", month: "2-digit", year: "numeric",
  hour: "2-digit", minute: "2-digit", hour12: false,
  timeZone: "Europe/Skopje",
});

/** When the booking was made, in the business's zone. An em dash when unknown. */
export function formatBookedAt(createdAt: string | null | undefined): string {
  if (!createdAt) return "—";
  const d = new Date(createdAt);
  return Number.isNaN(d.getTime()) ? "—" : MK_DATETIME_FMT.format(d);
}

export function formatDate(dateStr: string): string {
  const d = new Date(dateStr + "T00:00:00");
  return `${DOW[d.getDay()]}, ${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}`;
}

/** Day and date without the year — for a column that already has one. */
export function formatDateMK(dateStr: string): string {
  const d = new Date(dateStr + "T00:00:00");
  return `${DOW[d.getDay()]}, ${d.getDate()} ${MON[d.getMonth()]}`;
}

/**
 * Money, as the portal has always written it.
 *
 * NOTE the unit: this renders "550 MKD" while every design, the public booking
 * flow and the rest of the portal write "550 ден.". → Backlog IMP-43
 */
export function formatMKD(amount: number): string {
  return `${amount.toLocaleString()} MKD`;
}

export function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function generateRecurringDates(
  startDate: string,
  frequency: Recurring["frequency"],
  until: string,
): string[] {
  if (!startDate || !until) return [startDate];
  const dates: string[] = [];
  const end = new Date(until + "T00:00:00");
  const cur = new Date(startDate + "T00:00:00");
  while (cur <= end) {
    dates.push(cur.toISOString().split("T")[0]);
    if (frequency === "weekly") cur.setDate(cur.getDate() + 7);
    else if (frequency === "biweekly") cur.setDate(cur.getDate() + 14);
    else cur.setMonth(cur.getMonth() + 1);
  }
  return dates;
}

/** Half-hour slots across the day's opening hours. Closed days have none. */
export function generateTimeSlots(dateStr: string, wh: Record<string, WorkingHours>): string[] {
  if (!dateStr) return [];
  const d = new Date(dateStr + "T00:00:00");
  const h = wh[DAY_KEYS[d.getDay()]];
  if (!h || !h.isOpen) return [];
  const [fH, fM] = h.from.split(":").map(Number);
  const [tH, tM] = h.to.split(":").map(Number);
  const start = fH * 60 + fM;
  const end = tH * 60 + tM;
  const slots: string[] = [];
  for (let m = start; m < end; m += 30) {
    slots.push(`${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);
  }
  return slots;
}

export function buildStaffMap(staffList: StaffMember[]): Record<string, string> {
  const map: Record<string, string> = {};
  for (const s of staffList) map[s.id] = `${s.firstName} ${s.lastName}`;
  return map;
}

export function formatPhone(phone: string): string {
  const match = phone?.match(/^(\+389)(\d{2})(\d{3})(\d{3})$/);
  if (match) return `${match[1]} ${match[2]} ${match[3]} ${match[4]}`;
  return phone ?? "";
}

export function normalizeId(s: string): string {
  return s.replace(/-/g, "").toLowerCase();
}

/**
 * A booking as the API returns it, flattened for the table.
 *
 * A deposit counts only when its payment actually completed — a pending or
 * failed one is not money the business has.
 */
export function mapBooking(
  b: Record<string, unknown>,
  staffMap: Record<string, string> = {},
): Appointment {
  const start = new Date(b.startTime as string);
  const snap = readServiceSnapshot(b.serviceSnapshot);
  const svc = b.service as { id?: string; name?: string } | undefined;
  const staffId = (b.staffId as string) ?? "";
  const payment = b.payment as { amount?: unknown; status?: string } | null | undefined;
  const depositAmount =
    payment?.status === "completed" && payment?.amount != null
      ? typeof (payment.amount as { toNumber?: () => number }).toNumber === "function"
        ? (payment.amount as { toNumber: () => number }).toNumber()
        : Number(payment.amount)
      : null;
  const servicePrice = b.serviceSnapshot == null ? null : snap.price;

  return {
    id: b.id as string,
    customer: b.customerName as string,
    customerPhone: b.customerPhone as string,
    date: MK_DATE_FMT.format(start),
    time: MK_TIME_FMT.format(start),
    service: svc?.name ?? snap.name,
    serviceId: b.serviceId as string,
    servicePrice: servicePrice != null && Number.isFinite(servicePrice) ? servicePrice : null,
    depositAmount: depositAmount != null && Number.isFinite(depositAmount) ? depositAmount : null,
    staffId,
    staffName: staffMap[staffId] ?? "",
    notes: (b.notes as string) ?? "",
    isPast: start < new Date(),
    createdAt: (b.createdAt as string) ?? "",
    status: (b.status as string) ?? "confirmed",
    bookingToken: (b.bookingToken as string | null) ?? null,
    isRecurring: (b.recurringGroupId as string | null) != null,
    cancellationInitiator: (b.cancellationInitiator as string | null) ?? null,
  };
}

/** Newest booking first, then by appointment date. */
export function sortAppointments(arr: Appointment[]): Appointment[] {
  return [...arr].sort((a, b) => {
    const tA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const tB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    if (tB !== tA) return tB - tA;
    return a.date.localeCompare(b.date);
  });
}
