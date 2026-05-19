"use client";

import Link from "next/link";
import Image from "next/image";
import { useLanguage } from "@/contexts/LanguageContext";

export function PublicFooter({ showPricing = true }: { showPricing?: boolean }) {
  const { t } = useLanguage();

  const year = new Date().getFullYear();

  const productLinks = [
    { label: t.navFeatures, href: "#features" },
    { label: t.navHowItWorks, href: "#how-it-works" },
    ...(showPricing ? [{ label: t.navPricing ?? 'Pricing', href: "#pricing" }] : []),
    { label: t.bookADemo ?? 'Book a Demo', href: "/book/calendra" },
  ];

  const columns = [
    {
      heading: t.footerProduct,
      links: productLinks,
    },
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
    <footer className="bg-gray-900 text-gray-300">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-4">
          {/* Brand */}
          <div className="sm:col-span-2 lg:col-span-1">
            <Link href="/" className="flex items-center gap-2 mb-4">
              <Image src="/logo.png" alt="Calendra" width={48} height={32} className="rounded-lg" />
              <span className="text-xl font-bold text-white tracking-tight">Calendra</span>
            </Link>
            <p className="text-sm text-gray-400 leading-relaxed max-w-xs">
              {t.footerTagline}
            </p>
          </div>

          {/* Columns */}
          {columns.map((col) => (
            <div key={col.heading}>
              <h3 className="text-sm font-semibold text-white uppercase tracking-wider mb-4">
                {col.heading}
              </h3>
              <ul className="space-y-2.5">
                {col.links.map((link) => (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      className="text-sm text-gray-400 hover:text-white transition-colors"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-10 pt-8 border-t border-gray-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-gray-500">
          <span>© {year} Calendra. {t.footerRights}</span>
          <div className="flex items-center gap-4">
            <Link href="/privacy" className="hover:text-gray-300 transition-colors">{t.footerPrivacy}</Link>
            <Link href="/terms" className="hover:text-gray-300 transition-colors">{t.footerTerms}</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
