'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useLanguage } from '@/contexts/LanguageContext';
import { InviteBusinessButton } from '../businesses/InviteBusinessButton';

interface WeekTrend {
  week: string;   // "2026-05-19"
  manual: number;
  online: number;
}

interface DashboardData {
  businesses: { pending: number; approved: number; suspended: number };
  totalUsers: number;
  totalBookings: number;
  bookingTrends: WeekTrend[];
}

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

/* ── Inline booking-trend chart ────────────────────────────────────────────── */
function BookingTrendChart({ trends, t }: { trends: WeekTrend[]; t: Record<string, string> }) {
  const maxVal = Math.max(...trends.map((w) => w.manual + w.online), 1);

  // Format week label as "DD MMM"
  const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  function weekLabel(iso: string) {
    const d = new Date(iso + 'T00:00:00');
    return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
  }

  const totalManual = trends.reduce((s, w) => s + w.manual, 0);
  const totalOnline = trends.reduce((s, w) => s + w.online, 0);
  const grandTotal  = totalManual + totalOnline;

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
      {/* Header */}
      <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
        <h2 className="text-sm font-semibold text-gray-700">
          {t.bookingTrendTitle ?? 'Booking trend — last 8 weeks'}
        </h2>
        <div className="flex items-center gap-4 text-xs text-gray-500">
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#E80819] inline-block" />
            {t.manualBookingsLabel ?? 'Manual'} ({grandTotal > 0 ? Math.round((totalManual / grandTotal) * 100) : 0}%)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-indigo-500 inline-block" />
            {t.onlineBookingsLabel ?? 'Online'} ({grandTotal > 0 ? Math.round((totalOnline / grandTotal) * 100) : 0}%)
          </span>
        </div>
      </div>

      {/* Bar chart */}
      <div className="flex items-end gap-1.5 h-32">
        {trends.map((w) => {
          const total = w.manual + w.online;
          const totalPct = total / maxVal;
          const manualFrac = total > 0 ? w.manual / total : 0;
          return (
            <div key={w.week} className="flex-1 flex flex-col items-center gap-1 group/bar">
              {/* Stacked bar */}
              <div
                className="w-full rounded-t-md overflow-hidden flex flex-col-reverse relative"
                style={{ height: `${Math.max(totalPct * 100, total > 0 ? 4 : 0)}%` }}
                title={`${weekLabel(w.week)}: ${w.manual} manual, ${w.online} online`}
              >
                {/* Online (indigo, top) */}
                <div
                  className="w-full bg-indigo-500 transition-all duration-500"
                  style={{ height: `${(1 - manualFrac) * 100}%` }}
                />
                {/* Manual (red, bottom) */}
                <div
                  className="w-full bg-[#E80819] transition-all duration-500"
                  style={{ height: `${manualFrac * 100}%` }}
                />
              </div>
              {/* Tooltip on hover */}
              <div className="absolute bottom-full mb-1 left-1/2 -translate-x-1/2 hidden group-hover/bar:block z-10 bg-gray-900 text-white text-[10px] rounded px-1.5 py-0.5 whitespace-nowrap pointer-events-none">
                {w.manual + w.online} total
              </div>
            </div>
          );
        })}
      </div>

      {/* X-axis labels — show first, middle, last */}
      <div className="flex items-center mt-2">
        {trends.map((w, i) => {
          const show = i === 0 || i === Math.floor(trends.length / 2) || i === trends.length - 1;
          return (
            <div key={w.week} className="flex-1 text-center">
              {show && (
                <span className="text-[10px] text-gray-400">{weekLabel(w.week)}</span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function InternalDashboard() {
  const { t } = useLanguage();
  const [data, setData] = useState<DashboardData | null>(null);

  useEffect(() => {
    fetch('/api/v1/internal/dashboard')
      .then((r) => r.json())
      .then((d) => setData(d?.data ?? d))
      .catch(() => {});
  }, []);

  const pending      = data?.businesses.pending   ?? 0;
  const approved     = data?.businesses.approved  ?? 0;
  const suspended    = data?.businesses.suspended ?? 0;
  const totalUsers   = data?.totalUsers   ?? 0;
  const totalBookings = data?.totalBookings ?? 0;
  const bookingTrends = data?.bookingTrends ?? [];

  return (
    <div className="p-6 sm:p-8 max-w-7xl mx-auto">

      {/* Booking trend chart — above stat cards */}
      {bookingTrends.length > 0 ? (
        <div className="mb-6">
          <BookingTrendChart trends={bookingTrends} t={t} />
        </div>
      ) : (
        <div className="mb-6 bg-white rounded-2xl border border-gray-100 shadow-sm p-5 h-48 flex items-center justify-center">
          <div className="w-6 h-6 border-2 border-gray-200 border-t-[#E80819] rounded-full animate-spin" />
        </div>
      )}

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
