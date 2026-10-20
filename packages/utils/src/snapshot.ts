// ─────────────────────────────────────────────────────────────────────────────
// Booking.serviceSnapshot — the frozen copy of a service as it was when the
// booking was taken. It exists so that renaming or repricing a service never
// rewrites history.
//
// It is a JSON column, so nothing in the database enforces its shape. Two
// write paths disagreed about the type of `price`: the public booking path
// wrote `service.price.toString()` (a string) while the manual path and the
// seed wrote `Number(service.price)`. Analytics defended with `Number()`
// coercion; anything that forgot would concatenate instead of add. → DISC-03
//
// Both halves of that problem are fixed here:
//   • makeServiceSnapshot() is the only writer — price is always a number.
//   • readServiceSnapshot() is the only reader — it still parses the string
//     rows written before this change, which stay in the table forever.
// ─────────────────────────────────────────────────────────────────────────────

export interface ServiceSnapshot {
  name: string;
  price: number;
  durationMinutes: number;
}

export interface ServiceSnapshotSource {
  name: string;
  // Prisma hands back a Decimal; callers pass it straight through.
  price: { toString(): string } | number | string;
  durationMinutes: number;
}

export function makeServiceSnapshot(service: ServiceSnapshotSource): ServiceSnapshot {
  return {
    name: service.name,
    price: toPrice(service.price),
    durationMinutes: service.durationMinutes,
  };
}

/**
 * Read a snapshot of unknown provenance. Tolerates the legacy string price and
 * a missing or malformed column.
 *
 * An unreadable price becomes `0` rather than `NaN`: zero flows through the
 * penalty maths as a free cancel, which is the direction that cannot overcharge
 * a customer, whereas NaN would be written to `penaltyAmount` as garbage.
 */
export function readServiceSnapshot(raw: unknown): ServiceSnapshot {
  const snap = (raw ?? {}) as Partial<Record<keyof ServiceSnapshot, unknown>>;
  return {
    name: typeof snap.name === "string" ? snap.name : "",
    price: toPrice(snap.price),
    durationMinutes: toInt(snap.durationMinutes),
  };
}

function toPrice(value: unknown): number {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  if (value == null) return 0;
  const n = Number(typeof value === "object" ? value.toString() : value);
  return Number.isFinite(n) ? n : 0;
}

function toInt(value: unknown): number {
  const n = toPrice(value);
  return Number.isInteger(n) ? n : Math.round(n);
}
