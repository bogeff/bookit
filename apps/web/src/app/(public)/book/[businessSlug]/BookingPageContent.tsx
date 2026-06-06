"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/contexts/LanguageContext";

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

interface BusinessPublic {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  address: string | null;
  city: string | null;
  phone: string | null;
  phone2: string | null;
  email: string | null;
  website: string | null;
  mapsUrl: string | null;
  facebook: string | null;
  instagram: string | null;
  tiktok: string | null;
  logoUrl: string | null;
  averageRating: number | null;
  reviewCount: number;
  services: ServicePublic[];
  staff: StaffMemberPublic[];
  businessHours: Array<{
    dayOfWeek: string;
    openTime: string;
    closeTime: string;
  }>;
  depositConfig: {
    mode: string;
    amount: string;
    deadlineHours: number;
    isActive: boolean;
  } | null;
  activeClosure: { reason: string | null } | null;
}

const DAY_ORDER = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"];
const DAY_KEY: Record<string, string> = {
  MONDAY: "dayMon", TUESDAY: "dayTue", WEDNESDAY: "dayWed", THURSDAY: "dayThu",
  FRIDAY: "dayFri", SATURDAY: "daySat", SUNDAY: "daySun",
};

function BusinessLogo({ src, name }: { src: string | null; name: string }) {
  const initials = name
    .split(" ")
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");

  if (src) {
    return (
      <img
        src={src}
        alt={name}
        className="h-16 w-16 sm:h-20 sm:w-20 flex-shrink-0 rounded-2xl object-cover ring-1 ring-black/5 shadow-sm"
      />
    );
  }

  return (
    <div className="h-16 w-16 sm:h-20 sm:w-20 flex-shrink-0 rounded-2xl bg-red-100 flex items-center justify-center text-xl sm:text-2xl font-bold text-[#E80819] shadow-sm">
      {initials}
    </div>
  );
}

function StaffAvatar({ staff, size = "lg" }: { staff: StaffMemberPublic; size?: "lg" | "xl" }) {
  const initials = `${staff.firstName[0] ?? ""}${staff.lastName[0] ?? ""}`.toUpperCase();
  const cls = size === "xl"
    ? "h-20 w-20 rounded-full object-cover ring-4 ring-white shadow-md"
    : "h-14 w-14 rounded-full object-cover ring-2 ring-white shadow";
  const fallbackCls = size === "xl"
    ? "h-20 w-20 rounded-full bg-red-100 flex items-center justify-center text-2xl font-bold text-[#E80819] ring-4 ring-white shadow-md"
    : "h-14 w-14 rounded-full bg-red-100 flex items-center justify-center text-base font-bold text-[#E80819] ring-2 ring-white shadow";

  if (staff.photoUrl) {
    return <img src={staff.photoUrl} alt={`${staff.firstName} ${staff.lastName}`} className={cls} />;
  }
  return <div className={fallbackCls}>{initials}</div>;
}

// Social icon components
const FacebookIcon = () => (
  <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
    <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
  </svg>
);

const InstagramIcon = () => (
  <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
    <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/>
  </svg>
);

const TikTokIcon = () => (
  <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
    <path d="M19.59 6.69a4.83 4.83 0 01-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 01-2.88 2.5 2.89 2.89 0 01-2.89-2.89 2.89 2.89 0 012.89-2.89c.28 0 .54.04.79.1V9.01a6.33 6.33 0 00-.79-.05 6.34 6.34 0 00-6.34 6.34 6.34 6.34 0 006.34 6.34 6.34 6.34 0 006.33-6.34V8.69a8.18 8.18 0 004.77 1.52V6.74a4.85 4.85 0 01-1-.05z"/>
  </svg>
);

const GlobeIcon = () => (
  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9" />
  </svg>
);

const MailIcon = () => (
  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
  </svg>
);

function renderDescriptionHtml(raw: string): string {
  return raw
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/on\w+="[^"]*"/gi, '')
    .replace(/<\/?(div|p|br|h[1-6]|ul|ol|li|blockquote|pre|section|article|header|footer|nav|main|aside)[^>]*>/gi, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function normalizeUrl(url: string): string {
  if (!url) return url;
  if (url.startsWith("http://") || url.startsWith("https://")) return url;
  return `https://${url}`;
}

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
  const [shareCopied, setShareCopied] = useState(false);

  const socialLinks = [
    business.facebook && {
      href: normalizeUrl(business.facebook),
      icon: <FacebookIcon />,
      label: "Facebook",
      color: "text-blue-600 hover:text-blue-700",
    },
    business.instagram && {
      href: normalizeUrl(
        business.instagram.startsWith("@")
          ? `https://instagram.com/${business.instagram.slice(1)}`
          : business.instagram
      ),
      icon: <InstagramIcon />,
      label: "Instagram",
      color: "text-pink-500 hover:text-pink-600",
    },
    business.tiktok && {
      href: normalizeUrl(
        business.tiktok.startsWith("@")
          ? `https://tiktok.com/${business.tiktok}`
          : business.tiktok
      ),
      icon: <TikTokIcon />,
      label: "TikTok",
      color: "text-gray-800 hover:text-gray-900",
    },
  ].filter(Boolean) as Array<{ href: string; icon: React.ReactNode; label: string; color: string }>;

  const noHours = business.businessHours.length === 0;
  const noStaff = business.staff.length === 0;
  const showUnavailable = noHours || noStaff || !!business.activeClosure;

  async function handleShare() {
    const url = window.location.href;
    const isMobile = /android|iphone|ipad|ipod/i.test(navigator.userAgent);
    if (isMobile && navigator.share) {
      try { await navigator.share({ title: business.name, url }); } catch { /* cancelled */ }
    } else {
      try { await navigator.clipboard.writeText(url); } catch { /* ignore */ }
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 2000);
    }
  }

  function handleServiceClick(s: ServicePublic) {
    const publicStaff = (s.staffServices ?? []).filter((ss) => ss.staff.showOnPublicProfile !== false);
    if (publicStaff.length > 1) {
      setSelectedService(s);
    } else {
      const staffId = publicStaff[0]?.staff.id;
      const url = `/book/${businessSlug}/slots/${s.id}${staffId ? `?staffId=${staffId}` : ""}`;
      router.push(url);
    }
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div className="bg-white border-b">
        <div className="mx-auto max-w-2xl px-4 py-5 sm:py-8 relative">

          {/* Top-right action buttons: Share + Close */}
          <div className="absolute top-3 right-3 sm:top-4 sm:right-4 flex items-center gap-1">
            <button
              onClick={handleShare}
              aria-label="Share"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm text-gray-500 hover:text-gray-700 hover:bg-gray-100 transition-colors"
            >
              {shareCopied ? (
                <span className="text-green-600 font-medium text-xs">{t.copiedToClipboard}</span>
              ) : (
                <>
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
                  </svg>
                  <span className="hidden sm:inline">{t.shareProfile}</span>
                </>
              )}
            </button>
            <button
              onClick={() => router.push("/")}
              aria-label="Go home"
              className="p-2 rounded-full text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          {/* Logo + info row */}
          <div className="flex items-start gap-3 sm:gap-5">

            {/* Left column: logo + social icons */}
            <div className="flex flex-col items-center gap-2 sm:gap-2.5 flex-shrink-0">
              <BusinessLogo src={business.logoUrl} name={business.name} />
              {socialLinks.length > 0 && (
                <div className="flex items-center gap-1">
                  {socialLinks.map(({ href, icon, label, color }) => (
                    <a
                      key={label}
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={label}
                      className={`relative flex items-center justify-center w-10 h-10 rounded-xl active:bg-gray-100 active:scale-95 transition-all touch-manipulation ${color}`}
                      onClick={(e) => e.stopPropagation()}
                    >
                      {icon}
                    </a>
                  ))}
                </div>
              )}
            </div>

            {/* Right column: business info */}
            <div className="flex-1 min-w-0 pt-1">
              <h1 className="text-xl sm:text-2xl font-bold text-gray-900 leading-tight pr-20 sm:pr-24 break-words">{business.name}</h1>

              {/* Address */}
              {(business.address || business.city) && (
                <div className="mt-1">
                  {business.mapsUrl ? (
                    <a
                      href={normalizeUrl(business.mapsUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-[#E80819] transition-colors"
                    >
                      <span>📍</span>
                      <span>{[business.address, business.city].filter(Boolean).join(", ")}</span>
                    </a>
                  ) : (
                    <p className="text-sm text-gray-500">
                      📍 {[business.address, business.city].filter(Boolean).join(", ")}
                    </p>
                  )}
                </div>
              )}

              {/* Phone(s) */}
              {(business.phone || business.phone2) && (
                <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1">
                  {business.phone && (
                    <a
                      href={`tel:${business.phone}`}
                      className="inline-flex items-center gap-1.5 text-sm text-emerald-600 hover:text-emerald-700 font-medium transition-colors"
                    >
                      <svg className="h-3.5 w-3.5 shrink-0" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 6.75c0 8.284 6.716 15 15 15h2.25a2.25 2.25 0 002.25-2.25v-1.372c0-.516-.351-.966-.852-1.091l-4.423-1.106c-.44-.11-.902.055-1.173.417l-.97 1.293c-.282.376-.769.542-1.21.38a12.035 12.035 0 01-7.143-7.143c-.162-.441.004-.928.38-1.21l1.293-.97c.363-.271.527-.734.417-1.173L6.963 3.102a1.125 1.125 0 00-1.091-.852H4.5A2.25 2.25 0 002.25 4.5v2.25z" />
                      </svg>
                      {business.phone}
                    </a>
                  )}
                  {business.phone2 && (
                    <a
                      href={`tel:${business.phone2}`}
                      className="inline-flex items-center gap-1.5 text-sm text-emerald-600 hover:text-emerald-700 font-medium transition-colors"
                    >
                      <svg className="h-3.5 w-3.5 shrink-0" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 6.75c0 8.284 6.716 15 15 15h2.25a2.25 2.25 0 002.25-2.25v-1.372c0-.516-.351-.966-.852-1.091l-4.423-1.106c-.44-.11-.902.055-1.173.417l-.97 1.293c-.282.376-.769.542-1.21.38a12.035 12.035 0 01-7.143-7.143c-.162-.441.004-.928.38-1.21l1.293-.97c.363-.271.527-.734.417-1.173L6.963 3.102a1.125 1.125 0 00-1.091-.852H4.5A2.25 2.25 0 002.25 4.5v2.25z" />
                      </svg>
                      {business.phone2}
                    </a>
                  )}
                </div>
              )}

              {/* Email + Website */}
              {(business.email || business.website) && (
                <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1">
                  {business.email && (
                    <a
                      href={`mailto:${business.email}`}
                      className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-[#E80819] transition-colors"
                    >
                      <MailIcon />
                      <span>{business.email}</span>
                    </a>
                  )}
                  {business.website && (
                    <a
                      href={normalizeUrl(business.website)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-[#E80819] transition-colors"
                    >
                      <GlobeIcon />
                      <span className="truncate max-w-[200px]">
                        {business.website.replace(/^https?:\/\//, "")}
                      </span>
                    </a>
                  )}
                </div>
              )}

              {/* Rating */}
              {business.averageRating && (
                <p className="mt-1.5 text-sm text-gray-600">
                  <span className="text-yellow-500">{"★".repeat(Math.round(business.averageRating))}</span>
                  {" "}{business.averageRating}{" "}
                  <span className="text-gray-400">({business.reviewCount} {t.reviewsLabel})</span>
                </p>
              )}
            </div>
          </div>

          {/* Description */}
          {business.description && (
            <p className="mt-5 text-sm text-gray-600 leading-relaxed border-t border-gray-100 pt-4">
              {business.description}
            </p>
          )}

          {/* Working hours */}
          {business.businessHours.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500">
              {DAY_ORDER
                .filter((d) => business.businessHours.some((h) => h.dayOfWeek === d))
                .map((d) => {
                  const h = business.businessHours.find((bh) => bh.dayOfWeek === d)!;
                  return (
                    <span key={d}>
                      {t[DAY_KEY[d]] ?? d.slice(0, 3)} {h.openTime}–{h.closeTime}
                    </span>
                  );
                })}
            </div>
          )}
        </div>
      </div>

      {/* ── Service selection ──────────────────────────────────────────────── */}
      <div className="mx-auto max-w-2xl px-4 py-5 sm:py-8">
        {showUnavailable || business.services.length === 0 ? (
          /* ── Unavailable / no-services empty state ─────────────────────── */
          <div className="flex flex-col items-center text-center py-16 px-6">
            <div className="mb-5 flex h-20 w-20 items-center justify-center rounded-full bg-amber-50">
              <svg
                className="h-10 w-10 text-amber-400"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={1.5}
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 9v7.5"
                />
              </svg>
            </div>
            {!business.activeClosure && (
              <h2 className="text-xl font-bold text-gray-800">
                {t.noServicesTitle}
              </h2>
            )}
            {business.activeClosure ? (
              <p
                className="mt-2 text-sm text-gray-500 max-w-xs leading-relaxed"
                dangerouslySetInnerHTML={{
                  __html: business.activeClosure.reason ?? (t.temporarilyUnavailableDesc ?? 'This business is temporarily unavailable. Please check back later.'),
                }}
              />
            ) : (
              <p className="mt-2 text-sm text-gray-500 max-w-xs leading-relaxed">
                {t.noServicesDesc}
              </p>
            )}
            {business.phone && (
              <a
                href={`tel:${business.phone}`}
                className="mt-6 inline-flex items-center gap-2.5 rounded-xl bg-emerald-500 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-emerald-600 transition-colors"
              >
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 6.75c0 8.284 6.716 15 15 15h2.25a2.25 2.25 0 002.25-2.25v-1.372c0-.516-.351-.966-.852-1.091l-4.423-1.106c-.44-.11-.902.055-1.173.417l-.97 1.293c-.282.376-.769.542-1.21.38a12.035 12.035 0 01-7.143-7.143c-.162-.441.004-.928.38-1.21l1.293-.97c.363-.271.527-.734.417-1.173L6.963 3.102a1.125 1.125 0 00-1.091-.852H4.5A2.25 2.25 0 002.25 4.5v2.25z" />
                </svg>
                {t.callLabel} {business.name}
              </a>
            )}
            <p className="mt-4 text-xs text-gray-400">
              <Link href="/" className="underline hover:text-gray-600 transition-colors">
                {t.browseOtherBusinesses}
              </Link>
            </p>
          </div>
        ) : (
          <>
            {/* ── Step 2: Staff picker ─────────────────────────────────────── */}
            {selectedService ? (
              <div>
                <button
                  onClick={() => setSelectedService(null)}
                  className="inline-flex items-center gap-1 text-sm text-[#E80819] hover:text-[#E80819] font-medium mb-5"
                >
                  ← {selectedService.name}
                </button>
                <h2 className="text-lg font-semibold text-gray-900 mb-5">{t.chooseStaff}</h2>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {(selectedService.staffServices ?? []).filter((ss) => ss.staff.showOnPublicProfile !== false).map(({ staff }) => (
                    <button
                      key={staff.id}
                      onClick={() => router.push(`/book/${businessSlug}/slots/${selectedService.id}?staffId=${staff.id}`)}
                      className="relative flex flex-col items-center gap-3 p-4 sm:p-5 rounded-2xl border-2 border-gray-200 bg-white text-center group
                        transition-all duration-200 ease-out touch-manipulation
                        hover:border-[#E80819] hover:shadow-xl active:scale-95 active:bg-gray-50"
                    >
                      <div className="shrink-0 mt-1">
                        <StaffAvatar staff={staff} size="xl" />
                      </div>
                      <div>
                        <p className="font-semibold text-gray-900 text-sm leading-tight overflow-hidden text-ellipsis max-w-[120px]">
                          {staff.firstName} {staff.lastName}
                        </p>
                        <p className="text-xs text-[#E80819] mt-1 font-medium">
                          {t.selectService} →
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              /* ── Step 1: Service list ─────────────────────────────────────── */
              <>
                <h2 className="text-lg font-semibold text-gray-900 mb-4">{t.chooseService}</h2>
                <div className="grid gap-3">
                  {business.services.filter((s) => (s.staffServices ?? []).length > 0).map((s) => {
                    const staffList = s.staffServices ?? [];
                    const publicStaff = staffList.filter((ss) => ss.staff.showOnPublicProfile !== false);
                    const hasMultipleStaff = publicStaff.length > 1;

                    return (
                      <button
                        key={s.id}
                        onClick={() => handleServiceClick(s)}
                        className="rounded-xl border bg-white w-full flex items-center justify-between p-4 sm:p-5 hover:bg-gray-50 active:bg-gray-100 transition-colors text-left touch-manipulation min-h-[72px]"
                      >
                        <div className="flex-1 min-w-0 pr-3">
                          <h3 className="font-semibold text-gray-900 text-sm sm:text-base">{s.name}</h3>
                          {s.description && (
                            <div
                              className="text-sm text-gray-500 mt-0.5 line-clamp-2 [&_b]:font-semibold [&_strong]:font-semibold [&_i]:italic [&_em]:italic [&_u]:underline"
                              dangerouslySetInnerHTML={{ __html: renderDescriptionHtml(s.description) }}
                            />
                          )}
                          {s.durationMinutes > 0 && (
                            <p className="text-xs text-gray-400 mt-1">{s.durationMinutes} {t.durationMin}</p>
                          )}
                        </div>
                        <div className="text-right flex-shrink-0 flex flex-col items-end gap-1.5">
                          {Number(s.price) > 0 && (
                            <p className="font-bold text-gray-900 text-sm sm:text-base">
                              {Number(s.price).toLocaleString()} {t.currency}
                            </p>
                          )}
                          {s.noShowDeposit && s.depositValue && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-xs font-medium text-amber-700">
                              🔒 {s.depositType === "percentage"
                                ? `${Math.round(Number(s.price) * Number(s.depositValue) / 100).toLocaleString()} ${t.currency}`
                                : `${Number(s.depositValue).toLocaleString()} ${t.currency}`} {t.depositLabel?.toLowerCase()}
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-white bg-[#E80819] rounded-full px-2.5 py-1">
                            {hasMultipleStaff ? t.chooseStaff : t.selectService} →
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
