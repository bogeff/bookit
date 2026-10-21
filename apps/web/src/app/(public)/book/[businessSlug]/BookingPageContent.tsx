"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/contexts/LanguageContext";
import { BookingShell } from "@/components/book/BookingChrome";
import { BookingSteps } from "@/components/book/BookingSteps";
import { BusinessProfile, type BusinessProfileData } from "@/components/book/BusinessProfile";
import { BackLink, CallButton, EmptyState } from "@/components/book/ui";
import { glow, shade } from "@/lib/ns";
import { calculateDeposit, resolveDepositConfig } from "@bookit/utils";

interface StaffMemberPublic {
  id: string;
  firstName: string;
  lastName: string;
  photoUrl: string | null;
  showOnPublicProfile?: boolean;
}

interface ServicePublic {
  id: string;
  name: string;
  description: string | null;
  durationMinutes: number;
  price: string;
  noShowDeposit: boolean;
  depositType: string | null;
  depositValue: string | null;
  customSlots: string[] | null;
  staffServices?: Array<{ staff: StaffMemberPublic }>;
}

interface BusinessPublic extends BusinessProfileData {
  id: string;
  slug: string;
  services: ServicePublic[];
  staff: StaffMemberPublic[];
  depositConfig: {
    mode: string;
    amount: string;
    deadlineHours: number;
    isActive: boolean;
  } | null;
  isOnlineBookingEnabled?: boolean;
  activeClosure: { reason: string | null } | null;
}

/**
 * Service descriptions are rich text authored in the client portal. Block-level
 * tags are flattened to spaces so a description always renders as one paragraph;
 * scripts and inline event handlers are stripped.
 */
function renderDescriptionHtml(raw: string): string {
  return raw
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/on\w+="[^"]*"/gi, "")
    .replace(
      /<\/?(div|p|br|h[1-6]|ul|ol|li|blockquote|pre|section|article|header|footer|nav|main|aside)[^>]*>/gi,
      " ",
    )
    .replace(/\s{2,}/g, " ")
    .trim();
}

/* ── Staff avatar ─────────────────────────────────────────────────────────── */

function StaffAvatar({ staff }: { staff: StaffMemberPublic }) {
  const [failed, setFailed] = useState(false);
  const initials = `${staff.firstName[0] ?? ""}${staff.lastName[0] ?? ""}`.toUpperCase();

  if (staff.photoUrl && !failed) {
    return (
      <img
        src={staff.photoUrl}
        alt={`${staff.firstName} ${staff.lastName}`}
        onError={() => setFailed(true)}
        className="h-[72px] w-[72px] rounded-full border border-line/10 object-cover"
      />
    );
  }
  return (
    <div
      className="grid h-[72px] w-[72px] place-items-center rounded-full border border-line/10 text-xl font-extrabold text-white"
      style={{ background: `linear-gradient(135deg, ${glow(0.9)}, #6E0410)` }}
    >
      {initials}
    </div>
  );
}

/* ── Page ─────────────────────────────────────────────────────────────────── */

export function BookingPageContent({
  business,
  businessSlug,
}: {
  business: BusinessPublic;
  businessSlug: string;
}) {
  const { t } = useLanguage();
  const router = useRouter();
  const [selectedService, setSelectedService] = useState<ServicePublic | null>(null);

  const bookableServices = business.services.filter((s) => (s.staffServices ?? []).length > 0);
  const showUnavailable =
    business.businessHours.length === 0 ||
    business.staff.length === 0 ||
    !!business.activeClosure ||
    business.isOnlineBookingEnabled === false;

  function publicStaffFor(s: ServicePublic) {
    return (s.staffServices ?? []).filter((ss) => ss.staff.showOnPublicProfile !== false);
  }

  function handleServiceClick(s: ServicePublic) {
    const staff = publicStaffFor(s);
    if (staff.length > 1) {
      setSelectedService(s);
      return;
    }
    const staffId = staff[0]?.staff.id;
    router.push(`/book/${businessSlug}/slots/${s.id}${staffId ? `?staffId=${staffId}` : ""}`);
  }

  function depositChip(s: ServicePublic) {
    if (!s.noShowDeposit || !s.depositValue) return null;
    // Display only — but it must agree with what the API charges, so it runs
    // the same helper rather than a third copy of the maths. This chip used
    // Math.round and no price clamp, the divergence DISC-01 described.
    const config = resolveDepositConfig(
      {
        noShowDeposit: s.noShowDeposit,
        depositType: s.depositType === "percentage" || s.depositType === "fixed" ? s.depositType : null,
        depositValue: Number(s.depositValue),
      },
      business.depositConfig && business.depositConfig.isActive
        ? {
            mode: business.depositConfig.mode === "percentage" ? "percentage" : "fixed",
            amount: Number(business.depositConfig.amount),
            deadlineHours: business.depositConfig.deadlineHours,
          }
        : null
    );
    if (!config) return null;
    const amount = calculateDeposit(Number(s.price), config);
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[rgb(var(--ns-warn-dot)/.3)] bg-[rgb(var(--ns-warn-dot)/.1)] px-2 py-0.5 font-jetbrains text-[10.5px] font-semibold text-warn">
        <svg className="h-3 w-3" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z"
          />
        </svg>
        {amount.toLocaleString()} {t.currency} {t.depositLabel?.toLowerCase()}
      </span>
    );
  }

  return (
    <BookingShell businessName={business.name}>
      <BusinessProfile business={business} />

      {showUnavailable || bookableServices.length === 0 ? (
        <div className="mt-6">
          {business.isOnlineBookingEnabled === false ? (
            // The API refuses these bookings with 403 ONLINE_BOOKING_DISABLED;
            // this only saves the customer the round trip. → DISC-11
            <EmptyState tone="warn" title={t.onlineBookingOffTitle}>
              {t.onlineBookingOffDesc}
            </EmptyState>
          ) : business.activeClosure ? (
            <EmptyState tone="warn">
              <div
                dangerouslySetInnerHTML={{
                  __html:
                    business.activeClosure.reason ??
                    (t.temporarilyUnavailableDesc ??
                      "This business is temporarily unavailable. Please check back later."),
                }}
              />
            </EmptyState>
          ) : (
            <EmptyState title={t.noServicesTitle}>{t.noServicesDesc}</EmptyState>
          )}

          <div className="flex flex-col items-center gap-5">
            {business.phone && <CallButton phone={business.phone} label={`${t.callLabel} ${business.name}`} />}
            <Link
              href="/"
              className="text-xs text-faint underline decoration-line/30 underline-offset-4 transition-colors hover:text-ink"
            >
              {t.browseOtherBusinesses}
            </Link>
          </div>
        </div>
      ) : (
        <>
          <div className="mt-7">
            <BookingSteps current={1} />
          </div>

          {selectedService ? (
            /* ── Step 1b: which staff member ──────────────────────────────── */
            <div className="mt-6">
              <BackLink onClick={() => setSelectedService(null)}>{selectedService.name}</BackLink>

              <h2 className="ns-eyebrow mt-5">{t.chooseStaff}</h2>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {publicStaffFor(selectedService).map(({ staff }) => (
                  <button
                    key={staff.id}
                    type="button"
                    onClick={() =>
                      router.push(`/book/${businessSlug}/slots/${selectedService.id}?staffId=${staff.id}`)
                    }
                    className="group flex flex-col items-center gap-3.5 rounded-[18px] border border-line/10 bg-[linear-gradient(180deg,rgb(var(--ns-surface-hi)),rgb(var(--ns-surface-lo)))] p-4 text-center transition-all duration-200 ease-ns hover:-translate-y-0.5 hover:border-[rgb(255_74_87/.4)] active:translate-y-0 sm:p-5"
                    style={{ boxShadow: `0 18px 44px -28px ${shade(0.85)}` }}
                  >
                    <StaffAvatar staff={staff} />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-bold leading-tight text-ink">
                        {staff.firstName} {staff.lastName}
                      </span>
                      <span className="mt-1 block font-jetbrains text-[10.5px] font-semibold uppercase tracking-[.1em] text-accent opacity-70 transition-opacity group-hover:opacity-100">
                        {t.selectService} →
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            /* ── Step 1: which service ────────────────────────────────────── */
            <div className="mt-6">
              <h2 className="ns-eyebrow">{t.chooseService}</h2>
              <div className="mt-4 grid gap-2.5">
                {bookableServices.map((s) => {
                  const hasMultipleStaff = publicStaffFor(s).length > 1;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => handleServiceClick(s)}
                      className="group flex min-h-[76px] w-full items-center justify-between gap-3 rounded-[16px] border border-line/10 bg-[linear-gradient(180deg,rgb(var(--ns-surface-hi)),rgb(var(--ns-surface-lo)))] p-4 text-left transition-all duration-200 ease-ns hover:border-[rgb(255_74_87/.38)] hover:bg-line/[.03] sm:p-5"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block text-[15px] font-bold leading-snug text-ink sm:text-base">
                          {s.name}
                        </span>
                        {s.description && (
                          <span
                            className="mt-1 line-clamp-2 block text-sm text-muted [&_b]:font-semibold [&_em]:italic [&_i]:italic [&_strong]:font-semibold [&_u]:underline"
                            dangerouslySetInnerHTML={{ __html: renderDescriptionHtml(s.description) }}
                          />
                        )}
                        {s.durationMinutes > 0 && (
                          <span className="mt-1.5 block font-jetbrains text-[11px] text-faint">
                            {s.durationMinutes} {t.durationMin}
                          </span>
                        )}
                      </span>

                      <span className="flex flex-none flex-col items-end gap-2">
                        {Number(s.price) > 0 && (
                          <span className="font-jetbrains text-[15px] font-semibold text-ink sm:text-base">
                            {Number(s.price).toLocaleString()}{" "}
                            <span className="text-xs text-subtle">{t.currency}</span>
                          </span>
                        )}
                        {depositChip(s)}
                        <span className="ns-btn-primary inline-flex h-7 items-center rounded-full px-2.5 font-jetbrains text-[10.5px] font-bold uppercase tracking-[.08em]">
                          {hasMultipleStaff ? t.chooseStaff : t.selectService} →
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}
    </BookingShell>
  );
}
