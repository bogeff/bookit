/**
 * computeOnboardingCompleted — pure function that decides whether a business
 * has completed all 6 onboarding steps.
 *
 * Extracted from the GET /api/v1/internal/businesses route handler so it can
 * be unit-tested in isolation without Prisma or Express.
 *
 * The six criteria mirror exactly what OnboardingDrawer.tsx shows to the user:
 *   1. 2FA was configured at least once (counts as done even if admin later
 *      disabled it — same rule applied in the drawer, task 11).
 *   2. Profile complete: logo URL, non-empty name, description ≥ 5 chars,
 *      and at least one phone number (phone OR phone2).
 *   3. At least one ACTIVE staff member (filtered separately via groupBy).
 *   4. Business hours are configured.
 *   5. At least one service exists.
 *   6. At least one booking has been recorded ever.
 */

export interface OnboardingInput {
  twoFactorConfigured: boolean;
  logoUrl: string | null | undefined;
  name: string | null | undefined;
  description: string | null | undefined;
  phone: string | null | undefined;
  phone2: string | null | undefined;
  activeStaffCount: number;
  businessHoursCount: number;
  servicesCount: number;
  bookingsCount: number;
}

export function computeOnboardingCompleted(input: OnboardingInput): boolean {
  const profileComplete =
    !!input.logoUrl &&
    typeof input.name === "string" && input.name.trim().length > 0 &&
    typeof input.description === "string" && input.description.trim().length >= 5 &&
    (
      (typeof input.phone === "string" && input.phone.trim().length > 0) ||
      (typeof input.phone2 === "string" && input.phone2.trim().length > 0)
    );

  return (
    input.twoFactorConfigured &&
    profileComplete &&
    input.activeStaffCount > 0 &&
    input.businessHoursCount > 0 &&
    input.servicesCount > 0 &&
    input.bookingsCount > 0
  );
}
