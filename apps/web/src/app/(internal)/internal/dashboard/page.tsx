'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useLanguage } from '@/contexts/LanguageContext';
import { InviteBusinessButton } from '../businesses/InviteBusinessButton';

interface DashboardData {
  businesses: { pending: number; approved: number; suspended: number };
  totalUsers: number;
  totalBookings: number;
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
    <div className="absolute inset-x-0 bottom-0 h-0.5 bg-gradient-to-r from-transparent via-indigo-200 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200" />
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

export default function InternalDashboard() {
  const { t } = useLanguage();
  const [data, setData] = useState<DashboardData | null>(null);

  useEffect(() => {
    fetch('/api/v1/internal/dashboard')
      .then((r) => r.json())
      .then((d) => setData(d?.data ?? d))
      .catch(() => {});
  }, []);

  const pending = data?.businesses.pending ?? 0;
  const approved = data?.businesses.approved ?? 0;
  const suspended = data?.businesses.suspended ?? 0;
  const totalUsers = data?.totalUsers ?? 0;
  const totalBookings = data?.totalBookings ?? 0;

  return (
    <div className="p-6 sm:p-8 max-w-7xl mx-auto">
      {/* Page header */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900">{t.platformOverview}</h1>
        <p className="mt-1 text-sm text-gray-500">{t.platformOverviewDesc}</p>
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
          href="/internal/customers?past=1"
          iconBg="bg-indigo-50"
          iconColor="text-indigo-600"
          icon={
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
          }
        />
      </div>

      {/* Quick actions + health + invite */}
      <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* Quick actions */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
          <h2 className="text-sm font-semibold text-gray-700 mb-3">{t.quickActions}</h2>
          <div className="space-y-1">
            {[
              { label: t.reviewPendingLabel, href: "/internal/businesses?status=pending", count: pending, accent: "text-amber-600" },
              { label: t.viewAllBusinessesLabel, href: "/internal/businesses", count: approved + suspended, accent: "text-indigo-600" },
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
              { label: t.approvalRateLabel, value: approved, total: approved + pending + suspended, color: "bg-indigo-500" },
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
        <div className="bg-gradient-to-br from-indigo-600 to-indigo-700 rounded-2xl p-5 text-white flex flex-col justify-between">
          <div>
            <div className="w-10 h-10 rounded-xl bg-indigo-500/40 flex items-center justify-center mb-3">
              <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
              </svg>
            </div>
            <h2 className="text-sm font-semibold text-white mb-1">{t.inviteNewBusinessLabel}</h2>
            <p className="text-xs text-indigo-200 mb-5">{t.inviteNewBusinessDesc}</p>
          </div>
          <InviteBusinessButton triggerClassName="inline-flex items-center gap-2 bg-white text-indigo-700 text-sm font-semibold px-4 py-2 rounded-lg hover:bg-indigo-50 active:bg-indigo-100 transition-colors self-start" />
        </div>
      </div>
    </div>
  );
}
