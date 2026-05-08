'use client';

import { useState, useEffect, useCallback, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useLanguage } from '@/contexts/LanguageContext';

interface SubscriptionItem {
  id: string;
  businessId: string;
  businessName: string;
  plan: string;
  status: 'active' | 'trial' | 'cancelled';
  monthlyFee: number;
  startDate: string;
  nextBillingDate: string | null;
  notes: string | null;
}

interface ListResponse {
  items: SubscriptionItem[];
  total: number;
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatMKD(n: number) {
  return `${n.toLocaleString()} MKD`;
}

function StatusPill({ status, t }: { status: SubscriptionItem['status']; t: Record<string, string> }) {
  const map = {
    active: { cls: 'bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500', label: t.statusApproved ?? 'Active' },
    trial: { cls: 'bg-blue-50 text-blue-700', dot: 'bg-blue-500', label: t.subscriptionTrialLabel ?? 'Trial' },
    cancelled: { cls: 'bg-gray-100 text-gray-500', dot: 'bg-gray-400', label: t.cancelled ?? 'Cancelled' },
  };
  const s = map[status];
  return (
    <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium ${s.cls}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${s.dot} inline-block`} />
      {s.label}
    </span>
  );
}

/* ─────────────────────────────────────────
   Inner content — uses useSearchParams
───────────────────────────────────────── */
function SubscriptionsContent() {
  const { t } = useLanguage();
  const searchParams = useSearchParams();
  const router = useRouter();

  const status = searchParams.get('status') ?? '';
  const page = searchParams.get('page') ?? '1';

  const [data, setData] = useState<ListResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const buildHref = useCallback(
    (overrides: Record<string, string>) => {
      const qs = new URLSearchParams();
      const merged = { status, page, ...overrides };
      if (merged.status) qs.set('status', merged.status);
      if (merged.page && merged.page !== '1') qs.set('page', merged.page);
      const str = qs.toString();
      return `/internal/subscriptions${str ? `?${str}` : ''}`;
    },
    [status, page]
  );

  useEffect(() => {
    setLoading(true);
    const qs = new URLSearchParams();
    if (status) qs.set('status', status);
    qs.set('page', page);
    fetch(`/api/v1/internal/subscriptions?${qs.toString()}`)
      .then((r) => r.json())
      .then((d) => setData(d?.data ?? d))
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, [status, page]);

  const items = data?.items ?? [];
  const activeCount = items.filter((s) => s.status === 'active').length;
  const trialCount = items.filter((s) => s.status === 'trial').length;
  const monthlyRevenue = items
    .filter((s) => s.status !== 'cancelled')
    .reduce((sum, s) => sum + s.monthlyFee, 0);

  const STATUS_TABS = [
    { value: '', label: t.allStatusLabel },
    { value: 'active', label: t.statusApproved },
    { value: 'trial', label: t.subscriptionTrialLabel ?? 'Trial' },
    { value: 'cancelled', label: t.cancelled ?? 'Cancelled' },
  ];

  return (
    <div className="p-6 sm:p-8 max-w-7xl mx-auto">
      {/* Page header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{t.subscriptions}</h1>
          <p className="mt-0.5 text-sm text-gray-500">{t.subscriptionsDesc}</p>
        </div>
        <Link
          href="/internal/config/subscription-models"
          className="inline-flex items-center gap-2 border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-sm font-medium px-4 py-2.5 rounded-xl transition-colors shrink-0"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
          </svg>
          {t.manageModels}
        </Link>
      </div>

      {/* Summary cards */}
      {!loading && items.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
          {[
            {
              label: t.activeSubscriptionsLabel,
              value: activeCount,
              icon: (
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              ),
              bg: 'bg-emerald-50',
              iconBg: 'bg-emerald-100',
              iconColor: 'text-emerald-600',
            },
            {
              label: t.trialSubscriptionsLabel,
              value: trialCount,
              icon: (
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              ),
              bg: 'bg-blue-50',
              iconBg: 'bg-blue-100',
              iconColor: 'text-blue-600',
            },
            {
              label: t.monthlyRevenueLabel,
              value: formatMKD(monthlyRevenue),
              icon: (
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              ),
              bg: 'bg-indigo-50',
              iconBg: 'bg-indigo-100',
              iconColor: 'text-indigo-600',
            },
          ].map((s) => (
            <div key={s.label} className={`${s.bg} rounded-2xl p-5 flex items-center gap-4`}>
              <div className={`w-10 h-10 rounded-xl ${s.iconBg} flex items-center justify-center shrink-0`}>
                <span className={s.iconColor}>{s.icon}</span>
              </div>
              <div>
                <p className="text-xl font-bold text-gray-900 tabular-nums">{s.value}</p>
                <p className="text-xs font-medium text-gray-500 mt-0.5">{s.label}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Status filter tabs */}
      <div className="flex p-1 bg-gray-100 rounded-xl gap-0.5 w-fit mb-5">
        {STATUS_TABS.map((tab) => (
          <Link
            key={tab.value}
            href={buildHref({ status: tab.value, page: '1' })}
            className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-all duration-150 whitespace-nowrap ${
              status === tab.value
                ? 'bg-white shadow-sm text-gray-900'
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            {tab.label}
          </Link>
        ))}
      </div>

      {/* Mobile card list */}
      <div className="sm:hidden space-y-2">
        {loading
          ? [...Array(4)].map((_, i) => (
              <div key={i} className="h-28 bg-gray-100 rounded-2xl animate-pulse" />
            ))
          : items.map((s) => (
              <div key={s.id} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Link
                      href={`/internal/registrations/${s.businessId}`}
                      className="font-semibold text-gray-900 hover:text-indigo-600 transition-colors"
                    >
                      {s.businessName}
                    </Link>
                    <p className="text-xs text-gray-400 mt-0.5">{s.plan || t.noPlan}</p>
                  </div>
                  <StatusPill status={s.status} t={t} />
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-gray-500">
                  <div>
                    <p className="text-gray-400">{t.monthlyPriceCol ?? 'Monthly fee'}</p>
                    <p className="font-semibold text-gray-700 tabular-nums">{formatMKD(s.monthlyFee)}</p>
                  </div>
                  <div>
                    <p className="text-gray-400">{t.nextBillingCol ?? 'Next billing'}</p>
                    <p className="font-semibold text-gray-700">
                      {s.nextBillingDate ? formatDate(s.nextBillingDate) : '–'}
                    </p>
                  </div>
                </div>
              </div>
            ))}
        {!loading && items.length === 0 && (
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm px-6 py-16 text-center">
            <svg className="w-10 h-10 text-gray-200 mx-auto mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
            </svg>
            <p className="text-sm text-gray-400">{t.noSubscriptionsFound ?? 'No subscriptions found.'}</p>
          </div>
        )}
      </div>

      {/* Desktop table */}
      <div className="hidden sm:block bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100 bg-gray-50/50">
                <th className="px-5 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">{t.businessCol}</th>
                <th className="px-5 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">{t.availablePlans}</th>
                <th className="px-5 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">{t.statusCol}</th>
                <th className="px-5 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">{t.startDate ?? 'Start Date'}</th>
                <th className="px-5 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">{t.nextBillingCol ?? 'Next Billing'}</th>
                <th className="px-5 py-3.5 text-right text-xs font-semibold text-gray-500 uppercase tracking-wide">{t.monthlyPriceCol}</th>
                <th className="px-5 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">{t.notes ?? 'Notes'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {loading ? (
                [...Array(5)].map((_, i) => (
                  <tr key={i}>
                    <td colSpan={7} className="px-5 py-4">
                      <div className="h-4 bg-gray-100 rounded animate-pulse" />
                    </td>
                  </tr>
                ))
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-16 text-center">
                    <div className="flex flex-col items-center gap-3">
                      <div className="w-14 h-14 rounded-2xl bg-gray-100 flex items-center justify-center">
                        <svg className="w-7 h-7 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
                        </svg>
                      </div>
                      <div>
                        <p className="text-sm font-medium text-gray-500">
                          {t.noSubscriptionsFound ?? 'No subscriptions found.'}
                        </p>
                        <p className="text-xs text-gray-400 mt-0.5">
                          {t.subscriptionsDesc}
                        </p>
                      </div>
                    </div>
                  </td>
                </tr>
              ) : (
                items.map((s) => (
                  <tr key={s.id} className="group hover:bg-gray-50/60 transition-colors duration-100">
                    <td className="px-5 py-4">
                      <Link
                        href={`/internal/registrations/${s.businessId}`}
                        className="font-medium text-gray-900 hover:text-indigo-600 hover:underline underline-offset-2 transition-colors"
                      >
                        {s.businessName}
                      </Link>
                    </td>
                    <td className="px-5 py-4">
                      <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-xs font-medium">
                        {s.plan || t.noPlan}
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      <StatusPill status={s.status} t={t} />
                    </td>
                    <td className="px-5 py-4 text-gray-500 whitespace-nowrap">
                      {formatDate(s.startDate)}
                    </td>
                    <td className="px-5 py-4 text-gray-500 whitespace-nowrap">
                      {s.nextBillingDate ? formatDate(s.nextBillingDate) : '–'}
                    </td>
                    <td className="px-5 py-4 text-right font-semibold text-gray-900 tabular-nums">
                      {formatMKD(s.monthlyFee)}
                    </td>
                    <td className="px-5 py-4 text-gray-400 text-xs max-w-[200px] truncate">
                      {s.notes ?? '–'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────
   Outer page — wraps in Suspense
───────────────────────────────────────── */
export default function SubscriptionsPage() {
  return (
    <Suspense fallback={
      <div className="p-6 sm:p-8 max-w-7xl mx-auto">
        <div className="h-8 w-48 bg-gray-100 rounded-xl animate-pulse mb-6" />
        <div className="space-y-2">
          {[...Array(5)].map((_, i) => <div key={i} className="h-14 bg-gray-100 rounded-2xl animate-pulse" />)}
        </div>
      </div>
    }>
      <SubscriptionsContent />
    </Suspense>
  );
}
