"use client";

import { useState } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { glow, shade } from "@/lib/ns";

/**
 * The business identity block at the top of every booking step.
 *
 * One component for all three steps. Before the redesign this markup existed
 * twice — `BookingHeader.tsx` (used by the slot and confirm pages) and an inline
 * copy inside `BookingPageContent.tsx` — which had already drifted apart (only
 * one of them handled a broken logo URL). `variant="compact"` is the trimmed
 * form the later steps use, so a customer mid-booking is not re-shown the
 * description and the full week of opening hours.
 */

export interface BusinessProfileData {
  name: string;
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
  businessHours: Array<{ dayOfWeek: string; openTime: string; closeTime: string }>;
}

const DAY_ORDER = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"];
const DAY_KEY: Record<string, string> = {
  MONDAY: "dayMon",
  TUESDAY: "dayTue",
  WEDNESDAY: "dayWed",
  THURSDAY: "dayThu",
  FRIDAY: "dayFri",
  SATURDAY: "daySat",
  SUNDAY: "daySun",
};

function normalizeUrl(url: string): string {
  if (!url) return url;
  if (url.startsWith("http://") || url.startsWith("https://")) return url;
  return `https://${url}`;
}

/* ── Logo ─────────────────────────────────────────────────────────────────── */

function BusinessLogo({ src, name, size }: { src: string | null; name: string; size: number }) {
  const [failed, setFailed] = useState(false);
  const initials = name
    .split(" ")
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");

  const common = "flex-none rounded-[16px] border border-line/10";
  const style = { width: size, height: size, boxShadow: `0 14px 36px -18px ${shade(0.9)}` };

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={name}
        style={style}
        onError={() => setFailed(true)}
        className={`${common} object-cover`}
      />
    );
  }
  return (
    <div
      style={{ ...style, background: `linear-gradient(135deg, ${glow(0.9)}, #6E0410)` }}
      className={`${common} grid place-items-center font-extrabold text-white`}
    >
      <span style={{ fontSize: Math.round(size / 2.8) }}>{initials}</span>
    </div>
  );
}

/* ── Rating ───────────────────────────────────────────────────────────────── */

function Rating({ rating, count }: { rating: number; count: number }) {
  const { t } = useLanguage();
  const rounded = Math.round(rating);
  return (
    <span className="inline-flex items-center gap-2">
      <span aria-hidden="true" className="text-sm leading-none text-warn-dot">
        {"★".repeat(rounded)}
        <span className="text-ghost">{"★".repeat(5 - rounded)}</span>
      </span>
      <span className="font-jetbrains text-xs font-semibold text-ink-2">{rating}</span>
      <span className="text-xs text-faint">
        ({count} {t.reviewsLabel})
      </span>
    </span>
  );
}

/* ── Socials ──────────────────────────────────────────────────────────────── */

const FacebookPath =
  "M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z";
const InstagramPath =
  "M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z";
const TikTokPath =
  "M19.59 6.69a4.83 4.83 0 01-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 01-2.88 2.5 2.89 2.89 0 01-2.89-2.89 2.89 2.89 0 012.89-2.89c.28 0 .54.04.79.1V9.01a6.33 6.33 0 00-.79-.05 6.34 6.34 0 00-6.34 6.34 6.34 6.34 0 006.34 6.34 6.34 6.34 0 006.33-6.34V8.69a8.18 8.18 0 004.77 1.52V6.74a4.85 4.85 0 01-1-.05z";

function socialLinksFor(b: BusinessProfileData) {
  const links: Array<{ href: string; label: string; path: string }> = [];
  if (b.facebook) links.push({ href: normalizeUrl(b.facebook), label: "Facebook", path: FacebookPath });
  if (b.instagram) {
    links.push({
      href: normalizeUrl(
        b.instagram.startsWith("@") ? `https://instagram.com/${b.instagram.slice(1)}` : b.instagram,
      ),
      label: "Instagram",
      path: InstagramPath,
    });
  }
  if (b.tiktok) {
    links.push({
      href: normalizeUrl(b.tiktok.startsWith("@") ? `https://tiktok.com/${b.tiktok}` : b.tiktok),
      label: "TikTok",
      path: TikTokPath,
    });
  }
  return links;
}

function Socials({ business }: { business: BusinessProfileData }) {
  const links = socialLinksFor(business);
  if (links.length === 0) return null;
  return (
    <div className="flex items-center gap-1.5">
      {links.map(({ href, label, path }) => (
        <a
          key={label}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          title={label}
          aria-label={label}
          className="grid h-9 w-9 place-items-center rounded-[11px] border border-line/[.12] text-muted transition-colors hover:border-line/30 hover:text-ink"
        >
          <svg className="h-[17px] w-[17px]" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path d={path} />
          </svg>
        </a>
      ))}
    </div>
  );
}

/* ── Contact rows ─────────────────────────────────────────────────────────── */

const PhonePath =
  "M2.25 6.75c0 8.284 6.716 15 15 15h2.25a2.25 2.25 0 002.25-2.25v-1.372c0-.516-.351-.966-.852-1.091l-4.423-1.106c-.44-.11-.902.055-1.173.417l-.97 1.293c-.282.376-.769.542-1.21.38a12.035 12.035 0 01-7.143-7.143c-.162-.441.004-.928.38-1.21l1.293-.97c.363-.271.527-.734.417-1.173L6.963 3.102a1.125 1.125 0 00-1.091-.852H4.5A2.25 2.25 0 002.25 4.5v2.25z";

function StrokeIcon({ d, className = "h-4 w-4" }: { d: string; className?: string }) {
  return (
    <svg className={`flex-none ${className}`} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d={d} />
    </svg>
  );
}

/* ── Profile ──────────────────────────────────────────────────────────────── */

export function BusinessProfile({
  business,
  variant = "full",
}: {
  business: BusinessProfileData;
  variant?: "full" | "compact";
}) {
  const { t } = useLanguage();
  const compact = variant === "compact";
  const location = [business.address, business.city].filter(Boolean).join(", ");
  const openDays = DAY_ORDER.filter((d) => business.businessHours.some((h) => h.dayOfWeek === d));

  return (
    <section
      className={`relative rounded-[22px] border border-line/10 bg-[linear-gradient(180deg,rgb(var(--ns-surface-hi)),rgb(var(--ns-surface-lo)))] ${
        compact ? "p-4 sm:p-5" : "p-5 sm:p-7"
      }`}
      style={{ boxShadow: `0 30px 70px -36px ${shade(0.9)}` }}
    >
      <div className={`flex items-start ${compact ? "gap-3.5" : "gap-4 sm:gap-5"}`}>
        <div className="flex flex-none flex-col items-center gap-2.5">
          <BusinessLogo src={business.logoUrl} name={business.name} size={compact ? 52 : 76} />
          {!compact && <Socials business={business} />}
        </div>

        <div className="min-w-0 flex-1">
          <h1
            className={`break-words font-extrabold leading-[1.1] tracking-[-0.03em] text-ink ${
              compact ? "text-lg" : "text-[clamp(22px,4.4vw,30px)]"
            }`}
          >
            {business.name}
          </h1>

          {business.averageRating != null && (
            <div className="mt-1.5">
              <Rating rating={business.averageRating} count={business.reviewCount} />
            </div>
          )}

          {location && (
            <div className="mt-2">
              {business.mapsUrl ? (
                <a
                  href={normalizeUrl(business.mapsUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-start gap-1.5 text-sm text-muted transition-colors hover:text-link"
                >
                  <StrokeIcon
                    d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z"
                    className="mt-0.5 h-4 w-4"
                  />
                  <span>{location}</span>
                </a>
              ) : (
                <p className="inline-flex items-start gap-1.5 text-sm text-muted">
                  <StrokeIcon
                    d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z"
                    className="mt-0.5 h-4 w-4"
                  />
                  <span>{location}</span>
                </p>
              )}
            </div>
          )}

          {!compact && (business.phone || business.phone2) && (
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
              {[business.phone, business.phone2].filter(Boolean).map((p) => (
                <a
                  key={p}
                  href={`tel:${p}`}
                  className="inline-flex items-center gap-1.5 font-jetbrains text-[13px] font-semibold text-ok transition-opacity hover:opacity-80"
                >
                  <StrokeIcon d={PhonePath} className="h-3.5 w-3.5" />
                  {p}
                </a>
              ))}
            </div>
          )}

          {!compact && (business.email || business.website) && (
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
              {business.email && (
                <a
                  href={`mailto:${business.email}`}
                  className="inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-link"
                >
                  <StrokeIcon d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                  <span className="truncate">{business.email}</span>
                </a>
              )}
              {business.website && (
                <a
                  href={normalizeUrl(business.website)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-link"
                >
                  <StrokeIcon d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9" />
                  <span className="max-w-[220px] truncate">{business.website.replace(/^https?:\/\//, "")}</span>
                </a>
              )}
            </div>
          )}
        </div>
      </div>

      {!compact && business.description && (
        <p className="mt-5 border-t border-line/[.07] pt-4 text-sm leading-relaxed text-ink-3">
          {business.description}
        </p>
      )}

      {!compact && openDays.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 border-t border-line/[.07] pt-4">
          {openDays.map((d) => {
            const h = business.businessHours.find((bh) => bh.dayOfWeek === d)!;
            return (
              <span key={d} className="inline-flex items-center gap-1.5 font-jetbrains text-[11px] text-faint">
                <span className="font-semibold uppercase tracking-[.08em] text-subtle">
                  {t[DAY_KEY[d]] ?? d.slice(0, 3)}
                </span>
                <span>
                  {h.openTime}–{h.closeTime}
                </span>
              </span>
            );
          })}
        </div>
      )}
    </section>
  );
}
