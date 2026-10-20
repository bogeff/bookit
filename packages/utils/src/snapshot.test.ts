import { describe, it, expect } from "vitest";
import { makeServiceSnapshot, readServiceSnapshot } from "./snapshot";

describe("makeServiceSnapshot", () => {
  it("writes price as a number from a Prisma Decimal", () => {
    // Prisma's Decimal is an object with toString(); the public path used to
    // store the string it produced.
    const decimal = { toString: () => "1500.00" };
    expect(makeServiceSnapshot({ name: "Масажа", price: decimal, durationMinutes: 60 })).toEqual({
      name: "Масажа",
      price: 1500,
      durationMinutes: 60,
    });
  });

  it("passes a plain number through", () => {
    expect(makeServiceSnapshot({ name: "Шишање", price: 500, durationMinutes: 30 }).price).toBe(500);
  });

  it("keeps fractional prices", () => {
    expect(makeServiceSnapshot({ name: "x", price: "99.50", durationMinutes: 15 }).price).toBe(99.5);
  });
});

describe("readServiceSnapshot", () => {
  it("reads a current (number) row", () => {
    expect(readServiceSnapshot({ name: "Шишање", price: 500, durationMinutes: 30 })).toEqual({
      name: "Шишање",
      price: 500,
      durationMinutes: 30,
    });
  });

  it("reads a legacy (string) row written by the public booking path", () => {
    expect(readServiceSnapshot({ name: "Шишање", price: "500", durationMinutes: 30 })).toEqual({
      name: "Шишање",
      price: 500,
      durationMinutes: 30,
    });
  });

  it("reads a legacy decimal string", () => {
    expect(readServiceSnapshot({ name: "x", price: "2000.00", durationMinutes: 90 }).price).toBe(2000);
  });

  it("falls back to 0 for an unparseable price rather than NaN", () => {
    expect(readServiceSnapshot({ name: "x", price: "free", durationMinutes: 30 }).price).toBe(0);
    expect(readServiceSnapshot({ name: "x", price: {}, durationMinutes: 30 }).price).toBe(0);
  });

  it("survives a null or missing column", () => {
    expect(readServiceSnapshot(null)).toEqual({ name: "", price: 0, durationMinutes: 0 });
    expect(readServiceSnapshot(undefined)).toEqual({ name: "", price: 0, durationMinutes: 0 });
  });

  it("survives a partial row", () => {
    expect(readServiceSnapshot({ name: "Бричење" })).toEqual({
      name: "Бричење",
      price: 0,
      durationMinutes: 0,
    });
  });

  it("ignores a non-string name", () => {
    expect(readServiceSnapshot({ name: 42, price: 10, durationMinutes: 5 }).name).toBe("");
  });

  it("rounds a fractional duration to whole minutes", () => {
    expect(readServiceSnapshot({ name: "x", price: 0, durationMinutes: 30.4 }).durationMinutes).toBe(30);
  });

  // The concatenation bug DISC-03 warned about: "500" + 500 === "500500".
  it("a legacy row and a current row sum as numbers", () => {
    const legacy = readServiceSnapshot({ name: "a", price: "500", durationMinutes: 30 });
    const current = readServiceSnapshot({ name: "b", price: 500, durationMinutes: 30 });
    expect(legacy.price + current.price).toBe(1000);
  });
});
