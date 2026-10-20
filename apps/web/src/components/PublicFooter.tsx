"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useLanguage } from "@/contexts/LanguageContext";
import { scrollToSection } from "@/components/PublicHeader";

const columnHeading = "mb-1 font-jetbrains text-[11px] font-semibold uppercase leading-none tracking-[.14em] text-subtle";
const columnLink = "text-sm text-ink-2 transition-colors hover:text-accent-2";

export function PublicFooter({ showPricing = true }: { showPricing?: boolean }) {
  const { t } = useLanguage();
  const onHome = usePathname() === "/";

  const year = new Date().getFullYear();

  const sections = [
    { label: t.navFeatures, id: "features" },
    { label: t.navHowItWorks, id: "how-it-works" },
    ...(showPricing ? [{ label: t.navPricing ?? "Pricing", id: "pricing" }] : []),
  ];

  const columns = [
    {
      heading: t.footerCompany,
      links: [
        { label: t.footerAboutUs, href: "/about" },
        { label: t.footerContact, href: "/contact" },
      ],
    },
    {
      heading: t.footerLegal,
      links: [
        { label: t.footerPrivacy, href: "/privacy" },
        { label: t.footerTerms, href: "/terms" },
        { label: t.footerCookies, href: "/cookies" },
      ],
    },
  ];

  return (
    <footer className="ns-root relative overflow-clip border-t border-line/[.08] pt-16 text-ink">
      <div className="mx-auto max-w-[1240px] px-[clamp(18px,4vw,40px)]">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,190px),1fr))] gap-10">
          {/* Brand */}
          <div className="flex flex-col gap-3.5">
            <Link href="/" className="flex items-center gap-2.5">
              <Image src="/calendra-mark.png" alt="Calendra" width={30} height={30} className="h-[30px] w-[30px]" />
              <span className="text-lg font-extrabold tracking-[-0.03em]">Calendra</span>
            </Link>
            <p className="max-w-[260px] text-sm leading-[1.6] text-muted">{t.footerTagline}</p>
          </div>

          {/* Product — section links scroll in place on the homepage */}
          <div className="flex flex-col items-start gap-3">
            <h3 className={columnHeading}>{t.footerProduct}</h3>
            {sections.map((s) => (
              <Link
                key={s.id}
                href={`/#${s.id}`}
                onClick={(e) => {
                  if (!onHome) return;
                  e.preventDefault();
                  scrollToSection(s.id);
                }}
                className={columnLink}
              >
                {s.label}
              </Link>
            ))}
            <Link href="/book/calendra" className={columnLink}>
              {t.bookADemo ?? "Book a demo"}
            </Link>
          </div>

          {columns.map((col) => (
            <div key={col.heading} className="flex flex-col items-start gap-3">
              <h3 className={columnHeading}>{col.heading}</h3>
              {col.links.map((link) => (
                <Link key={link.href} href={link.href} className={columnLink}>
                  {link.label}
                </Link>
              ))}
            </div>
          ))}
        </div>

        <div className="mt-14 flex flex-wrap justify-between gap-3 border-t border-line/[.07] py-[22px] text-[13px] text-subtle">
          <span>© {year} Calendra. {t.footerRights}</span>
          <div className="flex flex-wrap gap-5">
            <Link href="/privacy" className="transition-colors hover:text-ink">{t.footerPrivacy}</Link>
            <Link href="/terms" className="transition-colors hover:text-ink">{t.footerTerms}</Link>
          </div>
        </div>
      </div>

      {/* Oversized faded wordmark */}
      <div
        aria-hidden="true"
        className="select-none whitespace-nowrap bg-clip-text pt-2 text-center text-[clamp(88px,22vw,340px)] font-extrabold leading-[.8] tracking-[-0.07em] text-transparent"
        style={{
          backgroundImage:
            "linear-gradient(180deg, rgb(232 8 25 / calc(.32 * var(--ns-glow))), rgb(232 8 25 / 0) 88%)",
        }}
      >
        Calendra
      </div>
    </footer>
  );
}
