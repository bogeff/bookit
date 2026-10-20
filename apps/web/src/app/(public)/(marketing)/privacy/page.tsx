"use client";

import Link from "next/link";
import { useLanguage } from "@/contexts/LanguageContext";

export default function PrivacyPage() {
  const { t } = useLanguage();
  return (
    <div className="mx-auto max-w-2xl px-4 py-20 sm:px-6 lg:px-8">
      <h1 className="text-3xl font-extrabold tracking-[-0.035em] text-ink mb-4">{t.footerPrivacy}</h1>
      <p className="text-muted mb-8">{t.pageComingSoonDesc}</p>
      <Link href="/" className="text-sm font-semibold text-link hover:text-accent-2 transition-colors">
        ← {t.backToHome}
      </Link>
    </div>
  );
}
