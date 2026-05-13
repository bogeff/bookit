"use client";

import Link from "next/link";
import { useState, useEffect, useRef } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { useRegisterModal } from "@/contexts/RegisterModalContext";
import { PublicHeader } from "@/components/PublicHeader";
import { PublicFooter } from "@/components/PublicFooter";

// ─── Types ───────────────────────────────────────────────────────────────────
interface BusinessCard {
  id: string;
  slug: string;
  name: string;
  city: string | null;
  address: string | null;
  logoUrl: string | null;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

const CATEGORIES = [
  "categoryBarber",
  "categoryHairSalon",
  "categoryBeauty",
  "categorySpa",
  "categoryMassage",
  "categoryDental",
  "categoryClinic",
  "categoryGym",
] as const;

const FEATURES = [
  {
    key: "feature1",
    icon: (
      <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 9v7.5m-9-6h.008v.008H12V9zm0 3.75h.008v.008H12v-.008zm0 3.75h.008v.008H12v-.008z" />
      </svg>
    ),
    color: "bg-indigo-50 text-indigo-600",
  },
  {
    key: "feature2",
    icon: (
      <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 1.5H8.25A2.25 2.25 0 006 3.75v16.5a2.25 2.25 0 002.25 2.25h7.5A2.25 2.25 0 0018 20.25V3.75a2.25 2.25 0 00-2.25-2.25H13.5m-3 0V3h3V1.5m-3 0h3m-3 18.75h3" />
      </svg>
    ),
    color: "bg-violet-50 text-violet-600",
  },
  {
    key: "feature3",
    icon: (
      <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v12m-3-2.818l.879.659c1.171.879 3.07.879 4.242 0 1.172-.879 1.172-2.303 0-3.182C13.536 12.219 12.768 12 12 12c-.725 0-1.45-.22-2.003-.659-1.106-.879-1.106-2.303 0-3.182s2.9-.879 4.006 0l.415.33M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    ),
    color: "bg-emerald-50 text-emerald-600",
  },
  {
    key: "feature4",
    icon: (
      <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" d="M15 19.128a9.38 9.38 0 002.625.372 9.337 9.337 0 004.121-.952 4.125 4.125 0 00-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 018.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0111.964-3.07M12 6.375a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0zm8.25 2.25a2.625 2.625 0 11-5.25 0 2.625 2.625 0 015.25 0z" />
      </svg>
    ),
    color: "bg-blue-50 text-blue-600",
  },
  {
    key: "feature5",
    icon: (
      <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 21l5.25-11.25L21 21m-9-3h7.5M3 5.621a48.474 48.474 0 016-.371m0 0c1.12 0 2.233.038 3.334.114M9 5.25V3m3.334 2.364C11.176 10.658 7.69 15.08 3 17.502m9.334-12.138c.896.061 1.785.147 2.666.257m-4.589 8.495a18.023 18.023 0 01-3.827-5.802" />
      </svg>
    ),
    color: "bg-amber-50 text-amber-600",
  },
  {
    key: "feature6",
    icon: (
      <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 8.25h19.5M2.25 9h19.5m-16.5 5.25h6m-6 2.25h3m-3.75 3h15a2.25 2.25 0 002.25-2.25V6.75A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25v10.5A2.25 2.25 0 004.5 19.5z" />
      </svg>
    ),
    color: "bg-rose-50 text-rose-600",
  },
] as const;

// ─── Pricing Section ─────────────────────────────────────────────────────────
interface PricingPlan {
  id: string;
  name: string;
  monthlyPrice: number;
  discount: number;
  trialDays: number;
  features: string[];
}

function PricingSection() {
  const { t } = useLanguage();
  const { open: openRegister } = useRegisterModal();
  const [plans, setPlans] = useState<PricingPlan[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`${API_URL}/api/v1/public/subscription-models`)
      .then((r) => r.json())
      .then((json) => {
        if (json.success && Array.isArray(json.data)) setPlans(json.data);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (!loading && plans.length === 0) return null;

  return (
    <section id="pricing" className="py-20 px-4 sm:px-6 lg:px-8 bg-white">
      <div className="mx-auto max-w-7xl">
        <div className="text-center mb-14">
          <h2 className="text-3xl sm:text-4xl font-bold text-gray-900">{t.pricingTitle ?? 'Simple, transparent pricing'}</h2>
          <p className="mt-3 text-lg text-gray-500 max-w-xl mx-auto">{t.pricingSubtitle ?? 'Choose the plan that fits your business'}</p>
        </div>
        {loading ? (
          <div className="flex justify-center py-10">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent" />
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 max-w-5xl mx-auto">
            {plans.map((plan, i) => {
              const highlighted = i === 1;
              const effectivePrice = plan.discount > 0
                ? Math.round(plan.monthlyPrice * (1 - plan.discount / 100))
                : plan.monthlyPrice;
              return (
                <div
                  key={plan.id}
                  className={`rounded-2xl border p-6 flex flex-col ${
                    highlighted
                      ? 'border-indigo-500 shadow-lg shadow-indigo-500/10 ring-1 ring-indigo-500'
                      : 'border-gray-200 shadow-sm'
                  }`}
                >
                  <h3 className="text-lg font-bold text-gray-900">{plan.name}</h3>
                  <div className="mt-3 flex items-baseline gap-1">
                    <span className="text-3xl font-bold text-gray-900">{effectivePrice.toLocaleString()}</span>
                    <span className="text-sm text-gray-500">MKD/{t.perMonth ?? 'mo'}</span>
                  </div>
                  {plan.discount > 0 && (
                    <p className="mt-1 text-xs text-emerald-600 font-medium">
                      -{plan.discount}% {t.discountBadge ?? 'off'} ({t.was ?? 'was'} {plan.monthlyPrice.toLocaleString()} MKD)
                    </p>
                  )}
                  {plan.trialDays > 0 && (
                    <p className="mt-2 text-xs text-indigo-600 font-medium">
                      {plan.trialDays} {t.trialDaysLabel ?? 'day trial'}
                    </p>
                  )}
                  <ul className="mt-5 space-y-2 flex-1">
                    {plan.features.map((f) => (
                      <li key={f} className="flex items-start gap-2 text-sm text-gray-600">
                        <svg className="w-4 h-4 text-emerald-500 mt-0.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                        </svg>
                        {f}
                      </li>
                    ))}
                  </ul>
                  <button
                    onClick={openRegister}
                    className={`mt-6 w-full py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                      highlighted
                        ? 'bg-indigo-900 text-white hover:bg-indigo-800'
                        : 'border border-gray-200 text-gray-700 hover:bg-gray-50'
                    }`}
                  >
                    {t.heroCtaPrimary}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

// ─── Browse Section ───────────────────────────────────────────────────────────
function BrowseSection({ maxItems = 12 }: { maxItems?: number }) {
  const { t } = useLanguage();
  const [query, setQuery] = useState("");
  const [businesses, setBusinesses] = useState<BusinessCard[]>([]);
  const [loading, setLoading] = useState(true);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  async function fetchBusinesses(q: string) {
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: String(maxItems) });
      if (q) params.set("q", q);
      const res = await fetch(`${API_URL}/api/v1/public/businesses/search?${params}`);
      const json = await res.json();
      if (json.success) setBusinesses(json.data);
    } catch {
      setBusinesses([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchBusinesses("");
  }, []);

  function handleInput(val: string) {
    setQuery(val);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => fetchBusinesses(val), 400);
  }

  return (
    <section id="browse" className="bg-gray-50 py-20 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        {/* Eyebrow */}
        <div className="text-center mb-10">
          <span className="inline-block rounded-full bg-indigo-100 px-3 py-1 text-xs font-semibold text-indigo-700 uppercase tracking-wider mb-4">
            {t.browseEyebrow}
          </span>
          <h2 className="text-3xl sm:text-4xl font-bold text-gray-900">{t.browseTitle}</h2>
          <p className="mt-3 text-lg text-gray-500 max-w-xl mx-auto">{t.browseSubtitle}</p>
        </div>

        {/* Search bar */}
        <div className="flex gap-3 max-w-xl mx-auto mb-6">
          <div className="relative flex-1">
            <svg className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
            </svg>
            <input
              type="text"
              value={query}
              onChange={(e) => handleInput(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="w-full rounded-xl border border-gray-200 bg-white pl-10 pr-4 py-3 text-sm shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
          <button
            onClick={() => fetchBusinesses(query)}
            className="rounded-xl bg-indigo-900 px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-indigo-800 transition-colors"
          >
            {t.searchButton}
          </button>
        </div>

        {/* Category chips */}
        <div className="flex flex-wrap gap-2 justify-center mb-10">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => handleInput(t[cat] ?? cat)}
              className="rounded-full border border-gray-200 bg-white px-4 py-1.5 text-sm text-gray-600 hover:border-indigo-400 hover:text-indigo-600 transition-colors shadow-sm"
            >
              {t[cat]}
            </button>
          ))}
        </div>

        {/* Results */}
        {loading ? (
          <p className="text-center text-sm text-gray-400 py-10">{t.loading}</p>
        ) : businesses.length === 0 ? (
          <div className="text-center py-16">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-gray-100">
              <svg className="h-7 w-7 text-gray-400" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 21v-7.5a.75.75 0 01.75-.75h3a.75.75 0 01.75.75V21m-4.5 0H2.36m11.14 0H18m0 0h3.64m-1.39 0V9.349m-16.5 11.65V9.35m0 0a3.001 3.001 0 003.75-.615A2.993 2.993 0 009.75 9.75c.896 0 1.7-.393 2.25-1.016a2.993 2.993 0 002.25 1.016c.896 0 1.7-.393 2.25-1.016a3.001 3.001 0 003.75.614m-16.5 0a3.004 3.004 0 01-.621-4.72L4.318 3.44A1.5 1.5 0 015.378 3h13.243a1.5 1.5 0 011.06.44l1.19 1.189a3 3 0 01-.621 4.72m-13.5 8.65h3.75a.75.75 0 00.75-.75V13.5a.75.75 0 00-.75-.75H6.75a.75.75 0 00-.75.75v3.75c0 .415.336.75.75.75z" />
              </svg>
            </div>
            <p className="font-semibold text-gray-700">{t.noResultsTitle}</p>
            <p className="mt-1 text-sm text-gray-400">{t.noResultsDesc}</p>
            <Link href="/register" className="mt-4 inline-block text-sm font-medium text-indigo-600 hover:text-indigo-500">
              {t.heroCtaPrimary} →
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {businesses.map((b) => (
              <Link
                key={b.id}
                href={`/book/${b.slug}`}
                className="group rounded-2xl bg-white border border-gray-100 shadow-sm hover:shadow-md hover:border-indigo-200 transition-all p-4 flex items-start gap-3"
              >
                <div className="flex-shrink-0 h-12 w-12 rounded-xl bg-indigo-50 flex items-center justify-center overflow-hidden">
                  {b.logoUrl ? (
                    <img src={b.logoUrl} alt={b.name} className="h-full w-full object-cover" />
                  ) : (
                    <svg className="h-6 w-6 text-indigo-400" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 21v-7.5a.75.75 0 01.75-.75h3a.75.75 0 01.75.75V21m-4.5 0H2.36m11.14 0H18m0 0h3.64m-1.39 0V9.349m-16.5 11.65V9.35m0 0a3.001 3.001 0 003.75-.615A2.993 2.993 0 009.75 9.75c.896 0 1.7-.393 2.25-1.016a2.993 2.993 0 002.25 1.016c.896 0 1.7-.393 2.25-1.016a3.001 3.001 0 003.75.614m-16.5 0a3.004 3.004 0 01-.621-4.72L4.318 3.44A1.5 1.5 0 015.378 3h13.243a1.5 1.5 0 011.06.44l1.19 1.189a3 3 0 01-.621 4.72m-13.5 8.65h3.75a.75.75 0 00.75-.75V13.5a.75.75 0 00-.75-.75H6.75a.75.75 0 00-.75.75v3.75c0 .415.336.75.75.75z" />
                    </svg>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-gray-900 text-sm truncate group-hover:text-indigo-700 transition-colors">{b.name}</p>
                  {(b.city || b.address) && (
                    <p className="text-xs text-gray-400 mt-0.5 truncate">{b.city ?? b.address}</p>
                  )}
                </div>
                <svg className="h-4 w-4 text-gray-300 group-hover:text-indigo-400 flex-shrink-0 mt-0.5 transition-colors" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
                </svg>
              </Link>
            ))}
          </div>
        )}

      </div>
    </section>
  );
}

// ─── Homepage Config Hook ────────────────────────────────────────────────────
interface HomepageConfig {
  showPricing: boolean;
  showSearchAndBusinesses: boolean;
  maxBusinessesShown: number;
}

function useHomepageConfig() {
  const [config, setConfig] = useState<HomepageConfig>({
    showPricing: true,
    showSearchAndBusinesses: true,
    maxBusinessesShown: 12,
  });

  useEffect(() => {
    fetch(`${API_URL}/api/v1/internal/config/homepage`)
      .then((r) => r.json())
      .then((json) => {
        if (json.success && json.data) setConfig(json.data);
      })
      .catch(() => {});
  }, []);

  return config;
}

// ─── Page ─────────────────────────────────────────────────────────────────────
export default function HomePage() {
  const { t } = useLanguage();
  const { open: openRegister } = useRegisterModal();
  const hpConfig = useHomepageConfig();

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <PublicHeader />

      <main className="flex-1 pt-16">
        {/* ── Hero ─────────────────────────────────────────────────────── */}
        <section className="relative overflow-hidden bg-gradient-to-br from-indigo-950 via-indigo-900 to-violet-900 py-24 sm:py-32 px-4 sm:px-6 lg:px-8">
          {/* Background decoration */}
          <div className="absolute inset-0 pointer-events-none">
            <div className="absolute -top-40 -right-32 h-96 w-96 rounded-full bg-violet-500/20 blur-3xl" />
            <div className="absolute -bottom-20 -left-20 h-72 w-72 rounded-full bg-indigo-400/20 blur-3xl" />
            <div className="absolute inset-0 bg-[url('data:image/svg+xml,%3Csvg width=%2260%22 height=%2260%22 viewBox=%220 0 60 60%22 xmlns=%22http://www.w3.org/2000/svg%22%3E%3Cg fill=%22none%22 fill-rule=%22evenodd%22%3E%3Cg fill=%22%23ffffff%22 fill-opacity=%220.03%22%3E%3Cpath d=%22M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z%22/%3E%3C/g%3E%3C/g%3E%3C/svg%3E')]" />
          </div>

          <div className="relative mx-auto max-w-4xl text-center">
            {/* Value chips */}
            <div className="flex flex-wrap justify-center gap-2 mb-8">
              {(["chipReminders", "chipDeposits", "chipStaff"] as const).map((chip) => (
                <span key={chip} className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-white/20 px-3 py-1 text-xs font-medium text-white/90 backdrop-blur-sm">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  {t[chip]}
                </span>
              ))}
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold text-white leading-tight tracking-tight">
              {t.heroTitle}
            </h1>
            <p className="mt-6 text-lg sm:text-xl text-indigo-200 max-w-2xl mx-auto leading-relaxed">
              {t.heroSubtitle}
            </p>

            <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
              <button
                onClick={openRegister}
                className="inline-flex items-center gap-2 rounded-xl bg-white px-7 py-3.5 text-sm font-bold text-indigo-900 shadow-lg hover:bg-indigo-50 transition-colors"
              >
                {t.heroCtaPrimary}
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
                </svg>
              </button>
              <a
                href="#how-it-works"
                className="inline-flex items-center gap-2 rounded-xl border border-white/30 px-7 py-3.5 text-sm font-semibold text-white/90 hover:bg-white/10 transition-colors"
              >
                {t.heroCtaSecondary}
              </a>
            </div>
          </div>
        </section>

        {/* ── Features ─────────────────────────────────────────────────── */}
        <section id="features" className="py-20 px-4 sm:px-6 lg:px-8 bg-white">
          <div className="mx-auto max-w-7xl">
            <div className="text-center mb-14">
              <h2 className="text-3xl sm:text-4xl font-bold text-gray-900">{t.featuresTitle}</h2>
              <p className="mt-3 text-lg text-gray-500 max-w-xl mx-auto">{t.featuresSubtitle}</p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {FEATURES.map(({ key, icon, color }) => (
                <div key={key} className="group rounded-2xl border border-gray-100 bg-white p-6 shadow-sm hover:shadow-md hover:border-indigo-100 transition-all">
                  <div className={`inline-flex h-11 w-11 items-center justify-center rounded-xl ${color} mb-4`}>
                    {icon}
                  </div>
                  <h3 className="font-semibold text-gray-900 mb-2">{t[`${key}Title` as keyof typeof t]}</h3>
                  <p className="text-sm text-gray-500 leading-relaxed">{t[`${key}Desc` as keyof typeof t]}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── How it works ─────────────────────────────────────────────── */}
        <section id="how-it-works" className="py-20 px-4 sm:px-6 lg:px-8 bg-gray-50">
          <div className="mx-auto max-w-4xl">
            <div className="text-center mb-14">
              <h2 className="text-3xl sm:text-4xl font-bold text-gray-900">{t.howItWorksTitle}</h2>
              <p className="mt-3 text-lg text-gray-500">{t.howItWorksSubtitle}</p>
            </div>
            <div className="relative">
              {/* Connector line */}
              <div className="hidden sm:block absolute top-10 left-[calc(16.67%+1px)] right-[calc(16.67%+1px)] h-px bg-gradient-to-r from-indigo-200 via-indigo-400 to-indigo-200" />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-8">
                {([
                  { num: "1", titleKey: "step1Title", descKey: "step1Desc" },
                  { num: "2", titleKey: "step2Title", descKey: "step2Desc" },
                  { num: "3", titleKey: "step3Title", descKey: "step3Desc" },
                ] as const).map((step) => (
                  <div key={step.num} className="flex flex-col items-center text-center">
                    <div className="relative z-10 flex h-20 w-20 items-center justify-center rounded-full bg-indigo-900 text-white text-2xl font-bold shadow-lg shadow-indigo-900/30 mb-5">
                      {step.num}
                    </div>
                    <h3 className="font-semibold text-gray-900 mb-2">{t[step.titleKey]}</h3>
                    <p className="text-sm text-gray-500 leading-relaxed max-w-xs">{t[step.descKey]}</p>
                  </div>
                ))}
              </div>
            </div>
            <div className="mt-12 text-center">
              <button
                onClick={openRegister}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-900 px-8 py-3.5 text-sm font-bold text-white shadow-sm hover:bg-indigo-800 transition-colors"
              >
                {t.heroCtaPrimary}
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
                </svg>
              </button>
            </div>
          </div>
        </section>

        {/* ── Pricing ──────────────────────────────────────────────────── */}
        {hpConfig.showPricing && <PricingSection />}

        {/* ── Browse ───────────────────────────────────────────────────── */}
        {hpConfig.showSearchAndBusinesses && <BrowseSection maxItems={hpConfig.maxBusinessesShown} />}

      </main>

      <PublicFooter />
    </div>
  );
}
