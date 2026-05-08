"use client";

import Link from "next/link";
import { useLanguage } from "@/contexts/LanguageContext";

export default function CookiesPage() {
  const { t } = useLanguage();
  return (
    <div className="mx-auto max-w-2xl px-4 py-20 sm:px-6 lg:px-8">
      <h1 className="text-3xl font-bold text-gray-900 mb-4">{t.footerCookies}</h1>
      <p className="text-gray-500 mb-8">{t.pageComingSoonDesc}</p>
      <Link href="/" className="text-sm font-medium text-indigo-600 hover:text-indigo-500">
        ← {t.backToHome}
      </Link>
    </div>
  );
}
