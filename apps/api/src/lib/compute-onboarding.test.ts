import { describe, it, expect } from "vitest";
import { computeOnboardingCompleted, type OnboardingInput } from "./compute-onboarding";

// ─── Fixture: a fully completed business ─────────────────────────────────────

const COMPLETE: OnboardingInput = {
  twoFactorConfigured: true,
  logoUrl: "https://example.com/logo.png",
  name: "My Business",
  description: "A proper description here",
  phone: "+38970123456",
  phone2: null,
  activeStaffCount: 1,
  businessHoursCount: 5,
  servicesCount: 2,
  bookingsCount: 3,
};

// ─── Happy path ───────────────────────────────────────────────────────────────

describe("computeOnboardingCompleted — all criteria met", () => {
  it("returns true when all 6 criteria are satisfied", () => {
    expect(computeOnboardingCompleted(COMPLETE)).toBe(true);
  });

  it("returns true when description is exactly 5 characters", () => {
    expect(computeOnboardingCompleted({ ...COMPLETE, description: "Hello" })).toBe(true);
  });

  it("returns true when only phone2 is present and phone is null", () => {
    expect(
      computeOnboardingCompleted({ ...COMPLETE, phone: null, phone2: "+38971999888" }),
    ).toBe(true);
  });

  it("returns true when only phone is present and phone2 is null", () => {
    expect(
      computeOnboardingCompleted({ ...COMPLETE, phone: "+38971999888", phone2: null }),
    ).toBe(true);
  });

  it("still returns true when 2FA was configured but admin later disabled it", () => {
    // We only check twoFactorConfigured, NOT twoFactorEnabled.
    // A business where admin turned off 2FA has twoFactorConfigured=true.
    expect(computeOnboardingCompleted({ ...COMPLETE, twoFactorConfigured: true })).toBe(true);
  });
});

// ─── 2FA criterion ────────────────────────────────────────────────────────────

describe("computeOnboardingCompleted — 2FA criterion", () => {
  it("returns false when 2FA was never configured", () => {
    expect(computeOnboardingCompleted({ ...COMPLETE, twoFactorConfigured: false })).toBe(false);
  });
});

// ─── Profile criterion ────────────────────────────────────────────────────────

describe("computeOnboardingCompleted — profile criterion", () => {
  it("returns false when logo is null", () => {
    expect(computeOnboardingCompleted({ ...COMPLETE, logoUrl: null })).toBe(false);
  });

  it("returns false when logo is undefined", () => {
    expect(computeOnboardingCompleted({ ...COMPLETE, logoUrl: undefined })).toBe(false);
  });

  it("returns false when logo is an empty string", () => {
    expect(computeOnboardingCompleted({ ...COMPLETE, logoUrl: "" })).toBe(false);
  });

  it("returns false when name is an empty string", () => {
    expect(computeOnboardingCompleted({ ...COMPLETE, name: "" })).toBe(false);
  });

  it("returns false when name is whitespace only", () => {
    expect(computeOnboardingCompleted({ ...COMPLETE, name: "   " })).toBe(false);
  });

  it("returns false when name is null", () => {
    expect(computeOnboardingCompleted({ ...COMPLETE, name: null })).toBe(false);
  });

  it("returns false when description is fewer than 5 characters", () => {
    expect(computeOnboardingCompleted({ ...COMPLETE, description: "Hi" })).toBe(false);
    expect(computeOnboardingCompleted({ ...COMPLETE, description: "1234" })).toBe(false);
  });

  it("returns false when description is an empty string", () => {
    expect(computeOnboardingCompleted({ ...COMPLETE, description: "" })).toBe(false);
  });

  it("returns false when description is null", () => {
    expect(computeOnboardingCompleted({ ...COMPLETE, description: null })).toBe(false);
  });

  it("returns false when neither phone nor phone2 is set", () => {
    expect(
      computeOnboardingCompleted({ ...COMPLETE, phone: null, phone2: null }),
    ).toBe(false);
  });

  it("returns false when both phone and phone2 are empty strings", () => {
    expect(
      computeOnboardingCompleted({ ...COMPLETE, phone: "", phone2: "" }),
    ).toBe(false);
  });

  it("returns false when both phone and phone2 are whitespace only", () => {
    expect(
      computeOnboardingCompleted({ ...COMPLETE, phone: "  ", phone2: "  " }),
    ).toBe(false);
  });
});

// ─── Staff criterion ──────────────────────────────────────────────────────────

describe("computeOnboardingCompleted — active staff criterion", () => {
  it("returns false when there are no active staff members", () => {
    expect(computeOnboardingCompleted({ ...COMPLETE, activeStaffCount: 0 })).toBe(false);
  });

  it("returns true with exactly one active staff member", () => {
    expect(computeOnboardingCompleted({ ...COMPLETE, activeStaffCount: 1 })).toBe(true);
  });
});

// ─── Business hours criterion ─────────────────────────────────────────────────

describe("computeOnboardingCompleted — business hours criterion", () => {
  it("returns false when no business hours have been configured", () => {
    expect(computeOnboardingCompleted({ ...COMPLETE, businessHoursCount: 0 })).toBe(false);
  });

  it("returns true with at least one business hours row", () => {
    expect(computeOnboardingCompleted({ ...COMPLETE, businessHoursCount: 1 })).toBe(true);
  });
});

// ─── Services criterion ───────────────────────────────────────────────────────

describe("computeOnboardingCompleted — services criterion", () => {
  it("returns false when there are no services", () => {
    expect(computeOnboardingCompleted({ ...COMPLETE, servicesCount: 0 })).toBe(false);
  });

  it("returns true with at least one service", () => {
    expect(computeOnboardingCompleted({ ...COMPLETE, servicesCount: 1 })).toBe(true);
  });
});

// ─── Bookings criterion ───────────────────────────────────────────────────────

describe("computeOnboardingCompleted — bookings criterion", () => {
  it("returns false when no bookings have been recorded", () => {
    expect(computeOnboardingCompleted({ ...COMPLETE, bookingsCount: 0 })).toBe(false);
  });

  it("returns true with at least one booking", () => {
    expect(computeOnboardingCompleted({ ...COMPLETE, bookingsCount: 1 })).toBe(true);
  });
});

// ─── Completeness: one failing criterion always flips the result ──────────────

describe("computeOnboardingCompleted — strict: single failing criterion", () => {
  const failCases: Array<[string, Partial<OnboardingInput>]> = [
    ["2FA not configured",             { twoFactorConfigured: false }],
    ["no logo",                        { logoUrl: null }],
    ["empty name",                     { name: "" }],
    ["description too short",         { description: "Hi" }],
    ["no phone numbers",              { phone: null, phone2: null }],
    ["no active staff",               { activeStaffCount: 0 }],
    ["no business hours",             { businessHoursCount: 0 }],
    ["no services",                   { servicesCount: 0 }],
    ["no bookings",                   { bookingsCount: 0 }],
  ];

  for (const [label, override] of failCases) {
    it(`returns false when: ${label}`, () => {
      expect(computeOnboardingCompleted({ ...COMPLETE, ...override })).toBe(false);
    });
  }
});

// ─── Brand new / all-zero business ───────────────────────────────────────────

describe("computeOnboardingCompleted — brand-new business", () => {
  it("returns false for an all-zero / brand-new business", () => {
    expect(
      computeOnboardingCompleted({
        twoFactorConfigured: false,
        logoUrl: null,
        name: "",
        description: "",
        phone: null,
        phone2: null,
        activeStaffCount: 0,
        businessHoursCount: 0,
        servicesCount: 0,
        bookingsCount: 0,
      }),
    ).toBe(false);
  });
});
