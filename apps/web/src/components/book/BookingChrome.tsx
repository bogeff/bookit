"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { ThemeToggle } from "@/components/ThemeToggle";
import { glow, line } from "@/lib/ns";
import { usePrefersReducedMotion } from "@/lib/useMediaQuery";

/** Height of the sticky booking header. */
export const BOOK_HEADER_HEIGHT = 68;

/* ── Share ────────────────────────────────────────────────────────────────── */

function ShareButton({ businessName }: { businessName: string }) {
  const { t } = useLanguage();
  const [copied, setCopied] = useState(false);

  async function handleShare() {
    const url = window.location.href;
    const isMobile = /android|iphone|ipad|ipod/i.test(navigator.userAgent);
    if (isMobile && navigator.share) {
      try {
        await navigator.share({ title: businessName, url });
      } catch {
        /* cancelled */
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      /* ignore */
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <button
      type="button"
      onClick={handleShare}
      aria-label={t.shareProfile ?? "Share"}
      title={t.shareProfile ?? "Share"}
      className="inline-flex h-10 items-center gap-2 rounded-[11px] border border-line/[.14] px-3 text-sm font-semibold text-ink-2 transition-colors hover:border-line/30 hover:text-ink"
    >
      {copied ? (
        <span className="font-jetbrains text-[11px] font-semibold tracking-[.06em] text-ok">
          {t.copiedToClipboard}
        </span>
      ) : (
        <>
          <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={1.9}
              d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z"
            />
          </svg>
          <span className="hidden sm:inline">{t.shareProfile}</span>
        </>
      )}
    </button>
  );
}

/* ── Header ───────────────────────────────────────────────────────────────── */

/**
 * Sticky header for the booking flow. Mirrors `PublicHeader` (68px, blurred
 * token background, theme toggle, language pill) but carries no marketing nav —
 * a customer who is mid-booking gets share and a way back to the homepage.
 */
function BookingHeaderBar({ businessName }: { businessName: string }) {
  const { t, lang, setLang } = useLanguage();

  return (
    <header className="sticky top-0 z-50 border-b border-line/[.07] bg-bg/[.74] backdrop-blur-lg backdrop-saturate-150">
      <div className="mx-auto flex h-[68px] max-w-[1100px] items-center gap-3 px-[clamp(16px,4vw,32px)]">
        <Link href="/" className="flex flex-none items-center gap-2.5" aria-label="Calendra">
          <Image
            src="/calendra-mark.png"
            alt="Calendra"
            width={30}
            height={30}
            priority
            className="h-[30px] w-[30px]"
          />
          <span className="hidden text-lg font-extrabold tracking-[-0.03em] text-ink min-[520px]:block">
            Calendra
          </span>
        </Link>

        <div className="ml-auto flex items-center gap-[clamp(8px,1.4vw,16px)]">
          <ShareButton businessName={businessName} />

          <ThemeToggle variant="pill" className="max-[859px]:hidden" />
          <ThemeToggle variant="icon" className="min-[860px]:hidden" />

          {/* Kept at every width, like PublicHeader: the booking flow is where a
              customer is most likely to need their own language, and there is no
              menu panel here to move it into. */}
          <div
            role="group"
            aria-label="Language"
            className="flex gap-0.5 rounded-full border border-line/[.12] bg-line/[.02] p-[3px]"
          >
            {(["mk", "en", "sq"] as const).map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => setLang(l)}
                aria-pressed={lang === l}
                className={`rounded-full px-[9px] py-1.5 font-jetbrains text-[11px] font-semibold leading-none tracking-[.06em] transition-colors ${
                  lang === l ? "bg-brand text-white" : "text-subtle hover:text-ink"
                }`}
              >
                {l.toUpperCase()}
              </button>
            ))}
          </div>

          <Link
            href="/"
            aria-label={t.goHomeNow ?? "Home"}
            title={t.goHomeNow ?? "Home"}
            className="grid h-10 w-10 flex-none place-items-center rounded-[11px] border border-line/[.14] text-muted transition-colors hover:border-line/30 hover:text-ink"
          >
            <svg className="h-[18px] w-[18px]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </Link>
        </div>
      </div>
    </header>
  );
}

/* ── Shell ────────────────────────────────────────────────────────────────── */

/**
 * Page shell shared by every step of the booking flow: the themed background
 * (56px grid under a single resting spotlight, plus one wide red glow), the
 * sticky header, and a slim footer.
 *
 * The decorative layers sit in `overflow-clip`, not `overflow-hidden` — a
 * hidden container is still a scroll container and can be dragged sideways by
 * focus or `scrollIntoView`. See Theming-and-Design-Tokens §Rules.
 */
export function BookingShell({
  businessName,
  children,
}: {
  businessName: string;
  children: React.ReactNode;
}) {
  const reducedMotion = usePrefersReducedMotion();
  const mask = "radial-gradient(620px circle at 68% 0%, #000, transparent 72%)";

  return (
    <div className="ns-root relative min-h-screen overflow-clip bg-bg text-ink">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[760px]"
        style={{
          backgroundImage: `linear-gradient(${line(0.06)} 1px, transparent 1px), linear-gradient(90deg, ${line(
            0.06,
          )} 1px, transparent 1px)`,
          backgroundSize: "56px 56px",
          backgroundPosition: "-1px -1px",
          maskImage: mask,
          WebkitMaskImage: mask,
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-[-180px] h-[760px] w-[1400px] -translate-x-1/2"
        style={{ background: `radial-gradient(closest-side, ${glow(0.3)}, ${glow(0.1)} 48%, transparent 74%)` }}
      />

      <div className="relative">
        <BookingHeaderBar businessName={businessName} />
        <main
          className={`mx-auto max-w-[760px] px-[clamp(16px,4vw,32px)] pb-16 pt-6 sm:pt-9 ${
            reducedMotion ? "" : "animate-ad-in"
          }`}
        >
          {children}
        </main>
        <BookingFooter />
      </div>
    </div>
  );
}

function BookingFooter() {
  const { t } = useLanguage();
  return (
    <footer className="relative border-t border-line/[.07] py-7">
      <div className="mx-auto flex max-w-[760px] flex-wrap items-center justify-center gap-x-5 gap-y-2 px-[clamp(16px,4vw,32px)] text-center">
        <Link
          href="/"
          className="font-jetbrains text-[11px] font-semibold uppercase tracking-[.12em] text-faint transition-colors hover:text-ink"
        >
          {t.poweredByCalendra ?? "Powered by Calendra"}
        </Link>
        <Link href="/privacy" className="text-xs text-faint transition-colors hover:text-ink">
          {t.footerPrivacy ?? "Privacy"}
        </Link>
        <Link href="/terms" className="text-xs text-faint transition-colors hover:text-ink">
          {t.footerTerms ?? "Terms"}
        </Link>
      </div>
    </footer>
  );
}
