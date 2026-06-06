'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useLanguage } from '@/contexts/LanguageContext';
import { InviteBusinessButton } from '../businesses/InviteBusinessButton';

interface TrendPoint {
  label: string;
  manual: number;
  online: number;
}

interface DashboardData {
  businesses: { pending: number; approved: number; suspended: number };
  totalUsers: number;
  totalBookings: number;
}

type TrendPeriod = 'week' | 'month' | 'year' | 'all';

const StatCard = ({
  label,
  value,
  href,
  icon,
  iconBg,
  iconColor,
  badge,
}: {
  label: string;
  value: string | number;
  href: string;
  icon: React.ReactNode;
  iconBg: string;
  iconColor: string;
  badge?: { text: string; color: string };
}) => (
  <Link
    href={href}
    className="group relative bg-white rounded-2xl border border-gray-100 shadow-sm p-5 flex flex-col gap-3 hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 overflow-hidden"
  >
    <div className="absolute inset-x-0 bottom-0 h-0.5 bg-gradient-to-r from-transparent via-red-200 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200" />
    <div className="flex items-start justify-between">
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${iconBg}`}>
        <span className={iconColor}>{icon}</span>
      </div>
      {badge && (
        <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${badge.color}`}>
          {badge.text}
        </span>
      )}
    </div>
    <div>
      <p className="text-2xl font-bold text-gray-900 tabular-nums">{value}</p>
      <p className="text-sm text-gray-500 mt-0.5">{label}</p>
    </div>
  </Link>
);

/* ── Booking-trend chart ───────────────────────────────────────────────────── */
const CHART_H = 120; // px — fixed height used for pixel-based bar heights

function BookingTrendChart({
  trends,
  period,
  onPeriodChange,
  loading,
  t,
}: {
  trends: TrendPoint[];
  period: TrendPeriod;
  onPeriodChange: (p: TrendPeriod) => void;
  loading: boolean;
  t: Record<string, string>;
}) {
  const maxVal = Math.max(...trends.map((w) => w.manual + w.online), 1);

  const totalManual = trends.reduce((s, w) => s + w.manual, 0);
  const totalOnline = trends.reduce((s, w) => s + w.online, 0);
  const grandTotal  = totalManual + totalOnline;

  const PERIODS: { key: TrendPeriod; label: string }[] = [
    { key: 'week',  label: t.trendThisWeek  ?? 'This Week'  },
    { key: 'month', label: t.trendThisMonth ?? 'This Month' },
    { key: 'year',  label: t.trendThisYear  ?? 'This Year'  },
    { key: 'all',   label: t.trendAllTime   ?? 'All Time'   },
  ];

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
      {/* Header row */}
      <div className="flex items-center justify-between mb-4 gap-3 flex-wrap">
        <div className="flex items-center gap-4 text-xs text-gray-500">
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#E80819] inline-block shrink-0" />
            {t.manualBookingsLabel ?? 'Manual'}
            {grandTotal > 0 && (
              <span className="text-gray-400">
                ({Math.round((totalManual / grandTotal) * 100)}%)
              </span>
            )}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-indigo-500 inline-block shrink-0" />
            {t.onlineBookingsLabel ?? 'Online'}
            {grandTotal > 0 && (
              <span className="text-gray-400">
                ({Math.round((totalOnline / grandTotal) * 100)}%)
              </span>
            )}
          </span>
        </div>

        {/* Period tabs */}
        <div className="flex gap-0.5 bg-gray-100 p-1 rounded-xl">
          {PERIODS.map(({ key, label }) => (
            <button
              key={key}
              onClick={() => onPeriodChange(key)}
              className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                period === key
                  ? 'bg-white text-gray-900 shadow-sm'
                  : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Chart area */}
      {loading ? (
        <div
          className="flex items-end gap-1 sm:gap-1.5"
          style={{ height: CHART_H }}
        >
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="flex-1 bg-gray-100 rounded-t-sm animate-pulse"
              style={{ height: Math.random() * 60 + 20 }}
            />
          ))}
        </div>
      ) : (
        <div
          className="flex items-end gap-0.5 sm:gap-1"
          style={{ height: CHART_H }}
        >
          {trends.map((w) => {
            const total = w.manual + w.online;
            // Absolute pixel heights — no CSS percentage dependency issues
            const totalPx = total > 0
              ? Math.max(Math.round((total / maxVal) * CHART_H), 4)
              : 0;
            const manualPx = total > 0
              ? Math.round((w.manual / total) * totalPx)
              : 0;
            const onlinePx = totalPx - manualPx;

            return (
              <div
                key={w.label}
                className="flex-1 flex flex-col justify-end group/bar relative"
                style={{ height: CHART_H }}
                title={`${w.label}: ${w.manual} ${t.manualBookingsLabel ?? 'manual'}, ${w.online} ${t.onlineBookingsLabel ?? 'online'}`}
              >
                {/* Hover tooltip */}
                {total > 0 && (
                  <div className="absolute bottom-full mb-1 left-1/2 -translate-x-1/2 hidden group-hover/bar:flex flex-col items-center z-10 pointer-events-none">
                    <div className="bg-gray-900 text-white text-[10px] rounded px-2 py-1 whitespace-nowrap shadow">
                      <span className="font-semibold">{total}</span>
                      {' · '}
                      <span className="text-red-300">{w.manual}↑</span>
                      {' '}
                      <span className="text-indigo-300">{w.online}↑</span>
                    </div>
                    <div className="w-1.5 h-1.5 bg-gray-900 rotate-45 -mt-0.5" />
                  </div>
                )}
                {/* Stacked bar: online on top, manual on bottom */}
                {onlinePx > 0 && (
                  <div
                    className="w-full rounded-t-sm"
                    style={{ height: onlinePx, backgroundColor: '#6366f1' }}
                  />
                )}
                {manualPx > 0 && (
                  <div
                    className="w-full"
                    style={{
                      height: manualPx,
                      backgroundColor: '#E80819',
                      borderRadius: onlinePx === 0 ? '2px 2px 0 0' : '0',
                    }}
                  />
                )}
                {total === 0 && (
                  <div className="w-full" style={{ height: 2, backgroundColor: '#e5e7eb' }} />
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* X-axis labels — evenly spaced */}
      {trends.length > 0 && (
        <div className="flex mt-2">
          {trends.map((w, i) => {
            const step = Math.max(1, Math.floor((trends.length - 1) / 5));
            const show = i === 0 || i % step === 0 || i === trends.length - 1;
            return (
              <div key={w.label} className="flex-1 text-center">
                {show && (
                  <span className="text-[9px] sm:text-[10px] text-gray-400 leading-none">
                    {w.label}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function InternalDashboard() {
  const { t } = useLanguage();
  const [data, setData] = useState<DashboardData | null>(null);
  const [trends, setTrends]   = useState<TrendPoint[]>([]);
  const [period, setPeriod]   = useState<TrendPeriod>('all');
  const [trendsLoading, setTrendsLoading] = useState(true);

  // Fetch core dashboard stats once
  useEffect(() => {
    fetch('/api/v1/internal/dashboard')
      .then((r) => r.json())
      .then((d) => setData(d?.data ?? d))
      .catch(() => {});
  }, []);

  // Fetch trends whenever period changes
  useEffect(() => {
    setTrendsLoading(true);
    fetch(`/api/v1/internal/dashboard/booking-trends?period=${period}`)
      .then((r) => r.json())
      .then((d) => setTrends(d?.data?.trends ?? []))
      .catch(() => setTrends([]))
      .finally(() => setTrendsLoading(false));
  }, [period]);

  const pending      = data?.businesses?.pending   ?? 0;
  const approved     = data?.businesses?.approved  ?? 0;
  const suspended    = data?.businesses?.suspended ?? 0;
  const totalUsers   = data?.totalUsers   ?? 0;
  const totalBookings = data?.totalBookings ?? 0;

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto">

      {/* Booking trend chart — above stat cards */}
      <div className="mb-6">
        <BookingTrendChart
          trends={trends}
          period={period}
          onPeriodChange={setPeriod}
          loading={trendsLoading}
          t={t}
        />
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        <StatCard
          label={t.pendingRegistrationsLabel}
          value={pending}
          href="/internal/businesses?status=pending"
          iconBg="bg-amber-50"
          iconColor="text-amber-600"
          badge={pending > 0 ? { text: t.needsReviewLabel, color: "bg-amber-50 text-amber-700" } : undefined}
          icon={
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          }
        />
        <StatCard
          label={t.approvedBusinessesLabel}
          value={approved}
          href="/internal/businesses?status=approved"
          iconBg="bg-emerald-50"
          iconColor="text-emerald-600"
          icon={
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          }
        />
        <StatCard
          label={t.suspendedLabel}
          value={suspended}
          href="/internal/businesses?status=suspended"
          iconBg="bg-red-50"
          iconColor="text-red-500"
          icon={
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
            </svg>
          }
        />
        <StatCard
          label={t.totalUsersLabel}
          value={totalUsers.toLocaleString()}
          href="#"
          iconBg="bg-blue-50"
          iconColor="text-blue-600"
          icon={
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
          }
        />
        <StatCard
          label={t.totalBookingsLabel}
          value={totalBookings.toLocaleString()}
          href="/internal/appointments?past=1"
          iconBg="bg-red-50"
          iconColor="text-[#E80819]"
          icon={
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
          }
        />
      </div>

      {/* Quick actions + health + invite */}
      <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* Quick actions */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
          <h2 className="text-sm font-semibold text-gray-700 mb-3">{t.quickActions}</h2>
          <div className="space-y-1">
            {[
              { label: t.reviewPendingLabel, href: "/internal/businesses?status=pending", count: pending, accent: "text-amber-600" },
              { label: t.viewAllBusinessesLabel, href: "/internal/businesses", count: approved + suspended, accent: "text-[#E80819]" },
              { label: t.managePayoutsLabel, href: "/internal/payouts", count: null, accent: "text-emerald-600" },
              { label: t.viewSubscriptionsLabel, href: "/internal/subscriptions", count: null, accent: "text-blue-600" },
            ].map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="flex items-center justify-between px-3 py-2.5 rounded-lg hover:bg-gray-50 transition-colors group"
              >
                <span className={`text-sm font-medium ${item.accent} group-hover:underline underline-offset-2`}>
                  {item.label}
                </span>
                <div className="flex items-center gap-1.5">
                  {item.count !== null && (
                    <span className="text-xs font-semibold text-gray-400 tabular-nums">{item.count}</span>
                  )}
                  <svg className="w-4 h-4 text-gray-300 group-hover:text-gray-400 transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                  </svg>
                </div>
              </Link>
            ))}
          </div>
        </div>

        {/* Platform health */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
          <h2 className="text-sm font-semibold text-gray-700 mb-4">{t.platformHealth}</h2>
          <div className="space-y-4">
            {[
              { label: t.activeBusinessesLabel, value: approved, total: approved + suspended, color: "bg-emerald-500" },
              { label: t.approvalRateLabel, value: approved, total: approved + pending + suspended, color: "bg-red-500" },
            ].map((item) => {
              const pct = item.total > 0 ? Math.round((item.value / item.total) * 100) : 0;
              return (
                <div key={item.label}>
                  <div className="flex justify-between text-sm mb-1.5">
                    <span className="text-gray-600">{item.label}</span>
                    <span className="font-bold text-gray-900">{pct}%</span>
                  </div>
                  <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-700 ease-out ${item.color}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Invite card */}
        <div className="bg-gradient-to-br from-[#E80819] to-[#cc0614] rounded-2xl p-5 text-white flex flex-col justify-between">
          <div>
            <div className="w-10 h-10 rounded-xl bg-red-500/40 flex items-center justify-center mb-3">
              <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
              </svg>
            </div>
            <h2 className="text-sm font-semibold text-white mb-1">{t.inviteNewBusinessLabel}</h2>
            <p className="text-xs text-red-200 mb-5">{t.inviteNewBusinessDesc}</p>
          </div>
          <InviteBusinessButton triggerClassName="inline-flex items-center gap-2 bg-white text-[#E80819] text-sm font-semibold px-4 py-2 rounded-lg hover:bg-red-50 active:bg-red-100 transition-colors self-start" />
        </div>
      </div>
    </div>
  );
}
