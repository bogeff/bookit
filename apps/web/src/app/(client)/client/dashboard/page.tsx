'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { useLanguage } from '@/contexts/LanguageContext';
import { useSetupWarnings } from '@/contexts/SetupWarningsContext';

// ─── Types ────────────────────────────────────────────────────────────────────

interface PeriodStats {
  count: number;
  earnings: number;
  deposits: number;
  avgValue: number;
}

interface Trends {
  todayVsYesterday:    number | null;
  monthCountVsLast:    number | null;
  monthEarningsVsLast: number | null;
  yearCountVsLast:     number | null;
  yearEarningsVsLast:  number | null;
}

interface UpcomingDay {
  date:    string;
  dayName: string;
  dayNum:  string;
  month:   string;
  count:   number;
}

interface Metrics {
  totalAllTime:     number;
  cancelledCount:   number;
  completedCount:   number;
  cancellationRate: number;
  completionRate:   number;
}

interface ChartPoint {
  label:    string;
  earnings: number;
  deposits: number;
  count:    number;
}

interface TodayBooking {
  id:             string;
  customerName:   string;
  startTime:      string;
  endTime:        string;
  serviceName:    string;
  staffFirstName: string;
  staffLastName:  string;
  staffPhotoUrl:  string | null;
  status:         string;
}

interface TopService {
  name:       string;
  count:      number;
  revenue:    number;
  percentage: number;
}

interface AnalyticsData {
  stats:         { today: PeriodStats; month: PeriodStats; year: PeriodStats };
  trends:        Trends;
  chart:         ChartPoint[];
  todaySchedule: TodayBooking[];
  upcomingDays:  UpcomingDay[];
  topServices:   TopService[];
  metrics:       Metrics;
}

type ChartPeriod = 'month' | 'year' | 'all';

const EMPTY_STATS: PeriodStats = { count: 0, earnings: 0, deposits: 0, avgValue: 0 };

// ─── Formatting helpers ───────────────────────────────────────────────────────

/** Safe number — guards against string-concatenation bugs from JSON-stored prices */
function safeN(n: unknown): number {
  const v = Number(n);
  return Number.isFinite(v) ? v : 0;
}

/** Short label for y-axis ticks */
function fmtNum(n: number): string {
  const v = safeN(n);
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 10_000)    return `${Math.round(v / 1_000)}K`;
  if (v >= 1_000)     return `${(v / 1_000).toFixed(1)}K`;
  return `${Math.round(v)}`;
}

/** Full MKD display — e.g. "1.5K ден." */
function fmtMkd(n: unknown): string {
  const v = safeN(n);
  if (v === 0) return '0 ден.';
  const r = Math.round(Math.abs(v));
  if (r >= 1_000_000) return `${(r / 1_000_000).toFixed(1)}M ден.`;
  if (r >= 100_000)   return `${Math.round(r / 1_000)}K ден.`;
  if (r >= 10_000)    return `${Math.round(r / 1_000)}K ден.`;
  if (r >= 1_000)     return `${(r / 1_000).toFixed(1)}K ден.`;
  return `${r} ден.`;
}

/** Nice rounded y-axis ceiling */
function niceMax(val: number): number {
  const v = safeN(val);
  if (v <= 0) return 1000;
  const tiers = [100,200,500,1000,2000,5000,10000,20000,50000,100000,200000,500000,1000000,2000000,5000000];
  return tiers.find(t => t >= v) ?? Math.ceil(v / 5_000_000) * 5_000_000;
}

/** Format time in Europe/Skopje */
const MK_TIME_FMT = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Skopje', hour: '2-digit', minute: '2-digit', hour12: false,
});
const fmtTime = (iso: string) => MK_TIME_FMT.format(new Date(iso));

// ─── Trend Badge ──────────────────────────────────────────────────────────────

function TrendBadge({ pct, label }: { pct: number | null | undefined; label: string }) {
  if (pct === null || pct === undefined) {
    return <span className="text-[11px] text-gray-300">—</span>;
  }
  const up   = pct >= 0;
  const zero = pct === 0;
  return (
    <div className={`flex items-center gap-1 text-[11px] font-semibold ${
      zero ? 'text-gray-400' : up ? 'text-emerald-600' : 'text-red-500'
    }`}>
      {!zero && (
        <svg className="h-3 w-3 shrink-0" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round"
            d={up ? 'M4.5 10.5L12 3m0 0l7.5 7.5M12 3v18' : 'M19.5 13.5L12 21m0 0l-7.5-7.5M12 21V3'} />
        </svg>
      )}
      <span>{zero ? '=' : `${Math.abs(pct)}%`}</span>
      <span className="font-normal text-gray-400">{label}</span>
    </div>
  );
}

// ─── Today Hero ───────────────────────────────────────────────────────────────

function TodayHero({
  stats,
  trend,
  t,
}: {
  stats: PeriodStats;
  trend: number | null | undefined;
  t: Record<string, string>;
}) {
  return (
    <div
      className="relative overflow-hidden rounded-2xl shadow-xl"
      style={{ background: 'linear-gradient(135deg, #9b0010 0%, #E80819 55%, #cc0614 100%)' }}
    >
      {/* Decorative blobs */}
      <div className="pointer-events-none absolute -right-10 -top-10 h-64 w-64 rounded-full"
        style={{ background: 'radial-gradient(circle, rgba(255,255,255,0.07) 0%, transparent 70%)' }} />
      <div className="pointer-events-none absolute -bottom-12 left-1/3 h-44 w-44 rounded-full"
        style={{ background: 'radial-gradient(circle, rgba(255,255,255,0.05) 0%, transparent 70%)' }} />
      {/* Ghost calendar */}
      <div className="pointer-events-none absolute right-6 top-5 opacity-[0.08]">
        <svg className="h-20 w-20 text-white" fill="none" viewBox="0 0 24 24" strokeWidth={1.2} stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round"
            d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 9v7.5" />
        </svg>
      </div>

      <div className="relative p-5 sm:p-7">
        <div className="mb-5 sm:mb-6 flex items-center gap-3 flex-wrap">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em]"
            style={{ color: 'rgba(199,210,254,0.75)' }}>
            {t.today}
          </p>
          {/* Trend vs yesterday */}
          {trend !== null && trend !== undefined && (
            <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
              trend >= 0 ? 'bg-emerald-500/20 text-emerald-300' : 'bg-red-500/20 text-red-300'
            }`}>
              {trend >= 0 ? '↑' : '↓'} {Math.abs(trend)}% {t.vsYesterday}
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-x-4 sm:gap-x-8 gap-y-5 sm:gap-y-6 sm:grid-cols-4">
          <div>
            <div className="text-4xl sm:text-5xl font-extrabold leading-none text-white tabular-nums">{stats.count}</div>
            <p className="mt-2 text-xs sm:text-sm" style={{ color: 'rgba(199,210,254,0.65)' }}>{t.bookingsCount}</p>
          </div>
          <div>
            <div className="text-3xl sm:text-4xl font-extrabold leading-none text-white tabular-nums">{fmtMkd(stats.earnings)}</div>
            <p className="mt-2 text-xs sm:text-sm" style={{ color: 'rgba(199,210,254,0.65)' }}>{t.earningsLabel}</p>
          </div>
          <div>
            <div className="text-3xl sm:text-4xl font-extrabold leading-none tabular-nums" style={{ color: '#6ee7b7' }}>
              {fmtMkd(stats.deposits)}
            </div>
            <p className="mt-2 text-xs sm:text-sm" style={{ color: 'rgba(199,210,254,0.65)' }}>{t.depositsCollected}</p>
          </div>
          <div>
            <div className="text-3xl sm:text-4xl font-extrabold leading-none tabular-nums" style={{ color: 'rgba(255,255,255,0.55)' }}>
              {stats.count > 0 ? fmtMkd(stats.avgValue) : '—'}
            </div>
            <p className="mt-2 text-xs sm:text-sm" style={{ color: 'rgba(199,210,254,0.65)' }}>{t.avgValue}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Quick Metrics Strip ──────────────────────────────────────────────────────

function QuickMetrics({ metrics, t }: { metrics: Metrics; t: Record<string, string> }) {
  const items = [
    {
      value: metrics.totalAllTime,
      label: t.totalAllTime,
      suffix: '',
      icon: (
        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round"
            d="M3.75 3v11.25A2.25 2.25 0 006 16.5h2.25M3.75 3h-1.5m1.5 0h16.5m0 0h1.5m-1.5 0v11.25A2.25 2.25 0 0118 16.5h-2.25m-7.5 0h7.5m-7.5 0l-1 3m8.5-3l1 3m0 0l.5 1.5m-.5-1.5h-9.5m0 0l-.5 1.5" />
        </svg>
      ),
      color: '#E80819',
    },
    {
      value: `${metrics.completionRate}%`,
      label: t.completionRate,
      suffix: '',
      icon: (
        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      ),
      color: '#059669',
    },
    {
      value: `${metrics.cancellationRate}%`,
      label: t.cancellationRate,
      suffix: '',
      icon: (
        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" d="M9.75 9.75l4.5 4.5m0-4.5l-4.5 4.5M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      ),
      color: '#ef4444',
    },
  ];

  return (
    <div className="grid grid-cols-3 gap-2 sm:gap-3">
      {items.map((item, i) => (
        <div
          key={i}
          className="flex items-center gap-2 sm:gap-3 rounded-2xl border border-gray-100 bg-white px-3 sm:px-5 py-3 sm:py-4 shadow-sm min-w-0"
        >
          <div className="hidden sm:flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
            style={{ background: `${item.color}18`, color: item.color }}>
            {item.icon}
          </div>
          <div className="min-w-0">
            <div className="text-lg sm:text-2xl font-extrabold tabular-nums leading-none text-gray-900">
              {item.value}
            </div>
            <p className="mt-0.5 text-[10px] sm:text-[11px] font-medium text-gray-400 truncate">{item.label}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

// ─── Upcoming Week Strip ──────────────────────────────────────────────────────

function UpcomingWeekStrip({ days, t }: { days: UpcomingDay[]; t: Record<string, string> }) {
  const maxCount = Math.max(...days.map(d => d.count), 1);

  const getBg = (count: number): string => {
    if (count === 0) return '#f9fafb';
    const intensity = count / maxCount;
    if (intensity > 0.66) return '#E80819';
    if (intensity > 0.33) return '#F83E5A';
    return '#fff1f2';
  };

  const getTextColor = (count: number): string => {
    const intensity = count / maxCount;
    if (intensity > 0.33) return '#fff';
    return count === 0 ? '#d1d5db' : '#E80819';
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
      <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
        <h2 className="text-[11px] font-bold uppercase tracking-widest" style={{ color: '#E80819' }}>
          {t.upcomingWeek}
        </h2>
        <Link href="/client/schedule"
          className="text-xs font-semibold transition-opacity hover:opacity-70"
          style={{ color: '#E80819' }}>
          {t.viewSchedule} →
        </Link>
      </div>

      <div className="grid grid-cols-7 divide-x divide-gray-100">
        {days.map((day) => {
          const bg   = getBg(day.count);
          const text = getTextColor(day.count);
          return (
            <div
              key={day.date}
              className="flex flex-col items-center gap-1.5 px-1 py-4 transition-all duration-200 hover:brightness-95"
              style={{ background: bg }}
              title={`${day.dayName} ${day.dayNum} ${day.month}: ${day.count} ${t.bookingsCount}`}
            >
              <p className="text-[10px] font-semibold uppercase tracking-wide"
                style={{ color: day.count === 0 ? '#9ca3af' : text }}>
                {day.dayName}
              </p>
              <div
                className="flex h-9 w-9 items-center justify-center rounded-xl text-sm font-bold"
                style={{ color: text }}
              >
                {day.dayNum}
              </div>
              {day.count > 0 ? (
                <span className="text-[11px] font-bold tabular-nums" style={{ color: text }}>
                  {day.count}
                </span>
              ) : (
                <span className="text-[11px]" style={{ color: '#d1d5db' }}>—</span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── Today Schedule ───────────────────────────────────────────────────────────

const STATUS_DOT: Record<string, string> = {
  confirmed: '#10b981',
  pending:   '#f59e0b',
  completed: '#9ca3af',
  no_show:   '#ef4444',
};

function TodaySchedule({ bookings, t }: { bookings: TodayBooking[]; t: Record<string, string> }) {
  const now = Date.now();

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
      <div className="flex shrink-0 items-center justify-between border-b border-gray-100 px-5 py-4">
        <div className="flex items-center gap-2.5">
          <h2 className="text-[11px] font-bold uppercase tracking-widest" style={{ color: '#E80819' }}>
            {t.todayAppointments}
          </h2>
          {bookings.length > 0 && (
            <span className="rounded-full px-2 py-0.5 text-xs font-bold"
              style={{ background: '#fff1f2', color: '#E80819' }}>
              {bookings.length}
            </span>
          )}
        </div>
        <Link href="/client/schedule"
          className="text-xs font-semibold transition-opacity hover:opacity-70"
          style={{ color: '#E80819' }}>
          {t.viewSchedule} →
        </Link>
      </div>

      {bookings.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center px-6 py-14 text-center">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl"
            style={{ background: '#fff1f2' }}>
            <svg className="h-7 w-7" style={{ color: '#E80819' }} fill="none" viewBox="0 0 24 24"
              strokeWidth={1.5} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round"
                d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 9v7.5" />
            </svg>
          </div>
          <p className="text-sm font-medium text-gray-500">{t.noAppointmentsToday}</p>
          <Link href="/client/business/appointments">
            <button
              className="mt-4 rounded-xl px-5 py-2 text-xs font-bold text-white shadow-sm transition-opacity hover:opacity-90"
              style={{ background: '#E80819' }}>
              + {t.addAppointment}
            </button>
          </Link>
        </div>
      ) : (
        <div className="divide-y divide-gray-50 overflow-y-auto" style={{ maxHeight: 364 }}>
          {bookings.map((b) => {
            const startMs = new Date(b.startTime).getTime();
            const endMs   = new Date(b.endTime).getTime();
            const isNow   = startMs <= now && endMs > now;
            const isPast  = endMs <= now;
            const dot     = STATUS_DOT[b.status] ?? STATUS_DOT.confirmed;

            return (
              <div
                key={b.id}
                className={`flex items-center gap-3 px-5 py-3 transition-colors ${
                  isPast ? 'opacity-40' : 'hover:bg-gray-50'
                }`}
                style={isNow ? { background: '#f5f3ff' } : undefined}
              >
                <div className="w-[58px] shrink-0 text-right">
                  <div className={`text-sm font-bold ${isNow ? '' : 'text-gray-800'}`}
                    style={isNow ? { color: '#E80819' } : undefined}>
                    {fmtTime(b.startTime)}
                  </div>
                  <div className="text-[11px] text-gray-400">{fmtTime(b.endTime)}</div>
                </div>

                <div className="shrink-0">
                  <div className="h-2 w-2 rounded-full" style={{ background: dot }} />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-sm font-semibold text-gray-900">{b.customerName}</p>
                    {isNow && (
                      <span className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
                        style={{ background: '#E80819' }}>
                        NOW
                      </span>
                    )}
                  </div>
                  <p className="truncate text-xs text-gray-400">{b.serviceName}</p>
                </div>

                {b.staffFirstName && (
                  <div className="shrink-0">
                    {b.staffPhotoUrl ? (
                      <img
                        src={b.staffPhotoUrl} alt=""
                        className="h-7 w-7 rounded-full object-cover ring-2 ring-white"
                      />
                    ) : (
                      <div
                        className="flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-bold ring-2 ring-white"
                        style={{ background: '#fff1f2', color: '#E80819' }}
                        title={`${b.staffFirstName} ${b.staffLastName}`}
                      >
                        {b.staffFirstName[0]}{b.staffLastName[0]}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── Top Services ─────────────────────────────────────────────────────────────

const TOP_COLORS = ['#E80819', '#F83E5A', '#fb7185', '#fca5a5', '#fecaca'];

function TopServicesCard({ services, t }: { services: TopService[]; t: Record<string, string> }) {
  const maxRevenue = Math.max(...services.map(s => safeN(s.revenue)), 1);

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
      <div className="shrink-0 border-b border-gray-100 px-5 py-4">
        <h2 className="text-[11px] font-bold uppercase tracking-widest" style={{ color: '#E80819' }}>
          {t.topServices}
        </h2>
      </div>

      {services.length === 0 ? (
        <div className="flex flex-1 items-center justify-center py-12 text-sm text-gray-400">
          {t.noDataYet}
        </div>
      ) : (
        <div className="divide-y divide-gray-50">
          {services.map((svc, i) => {
            const rev   = safeN(svc.revenue);
            const width = maxRevenue > 0 ? (rev / maxRevenue) * 100 : 0;
            return (
              <div key={svc.name}
                className="flex items-center gap-3 px-5 py-3.5 transition-colors hover:bg-gray-50">
                <div
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                  style={{ background: TOP_COLORS[i] ?? '#fecaca' }}>
                  {i + 1}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-semibold text-gray-800">{svc.name}</p>
                    <p className="shrink-0 text-xs font-bold text-gray-900 tabular-nums">{fmtMkd(rev)}</p>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-gray-100">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{ width: `${width}%`, background: TOP_COLORS[i] ?? '#fecaca' }}
                    />
                  </div>
                  <p className="mt-1 text-[10px] text-gray-400">
                    {svc.count}&nbsp;{t.bookingsCount}&nbsp;·&nbsp;{svc.percentage}%
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── Booking stat card ────────────────────────────────────────────────────────

function BookingCard({
  label,
  stats,
  countTrend,
  earningsTrend,
  trendLabel,
  t,
}: {
  label:         string;
  stats:         PeriodStats;
  countTrend?:   number | null;
  earningsTrend?: number | null;
  trendLabel?:   string;
  t:             Record<string, string>;
}) {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-gray-200 bg-white p-6 shadow-sm transition-shadow hover:shadow-md">
      <div className="absolute inset-y-0 left-0 w-1 rounded-l-2xl" style={{ background: '#E80819' }} />
      <div className="mb-4 flex items-start justify-between gap-2">
        <p className="text-[11px] font-bold uppercase tracking-widest text-gray-400">{label}</p>
        {trendLabel && <TrendBadge pct={countTrend} label={trendLabel} />}
      </div>
      <div className="text-4xl font-extrabold tabular-nums leading-none" style={{ color: '#E80819' }}>
        {stats.count}
      </div>
      <p className="mt-1.5 text-xs text-gray-400">{t.bookingsCount}</p>
      <div className="mt-4 border-t border-gray-100 pt-4">
        <div className="flex items-end justify-between">
          <div>
            <div className="text-xl font-bold tabular-nums text-gray-800">{fmtMkd(stats.earnings)}</div>
            <div className="mt-0.5 flex items-center gap-2">
              <p className="text-xs text-gray-400">{t.earningsLabel}</p>
              {trendLabel && <TrendBadge pct={earningsTrend} label={trendLabel} />}
            </div>
          </div>
          {stats.avgValue > 0 && (
            <div className="text-right">
              <div className="text-sm font-semibold tabular-nums text-gray-500">{fmtMkd(stats.avgValue)}</div>
              <p className="mt-0.5 text-[10px] text-gray-400">{t.avgValue}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Deposit card ─────────────────────────────────────────────────────────────

function DepositCard({ label, stats, t }: { label: string; stats: PeriodStats; t: Record<string, string> }) {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-gray-200 bg-white p-6 shadow-sm transition-shadow hover:shadow-md">
      <div className="absolute inset-y-0 left-0 w-1 rounded-l-2xl bg-emerald-500" />
      <p className="mb-4 text-[11px] font-bold uppercase tracking-widest text-gray-400">{label}</p>
      <div className="text-4xl font-extrabold tabular-nums leading-none text-emerald-700">
        {fmtMkd(stats.deposits)}
      </div>
      <p className="mt-1.5 text-xs text-gray-400">{t.depositsCollected}</p>
    </div>
  );
}

// ─── SVG Earnings Chart ───────────────────────────────────────────────────────

function EarningsChart({ data, t }: { data: ChartPoint[]; t: Record<string, string> }) {
  const [hovered, setHovered] = useState<number | null>(null);

  if (data.length === 0) {
    return (
      <div className="flex h-36 items-center justify-center text-sm text-gray-400">{t.noDataYet}</div>
    );
  }

  const W = 800, H = 260;
  const padL = 64, padR = 16, padT = 14, padB = 46;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;

  const maxVal = Math.max(
    ...data.flatMap(d => [safeN(d.earnings), safeN(d.deposits)]),
    0
  );
  const yMax   = niceMax(maxVal);
  const TICKS  = 5;
  const yStep  = yMax / TICKS;
  const n      = data.length;
  const groupW = innerW / n;
  const gap    = Math.max(1.5, groupW * 0.1);
  const barW   = Math.max(2, (groupW - gap * 3) / 2);

  const toY    = (v: number) => padT + innerH * (1 - Math.min(safeN(v), yMax) / yMax);
  const toBarH = (v: number) => Math.max(0, innerH * (Math.min(safeN(v), yMax) / yMax));

  const hov = hovered !== null ? data[hovered] : null;

  return (
    <div>
      {/* Hover tooltip row */}
      <div className="mb-2 flex h-6 items-center gap-5 text-sm">
        {hov ? (
          <>
            <span className="min-w-[44px] font-semibold text-gray-700">{hov.label}</span>
            <span style={{ color: '#E80819' }}>
              {t.chartEarnings}: <strong>{fmtMkd(hov.earnings)}</strong>
            </span>
            <span className="text-emerald-700">
              {t.chartDeposits}: <strong>{fmtMkd(hov.deposits)}</strong>
            </span>
            <span className="text-xs text-gray-400">{hov.count}&nbsp;{t.bookingsCount}</span>
          </>
        ) : (
          <span className="select-none text-xs text-gray-300">—</span>
        )}
      </div>

      <div className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full"
          style={{ minWidth: `${Math.max(320, n * 22)}px` }}
          onMouseLeave={() => setHovered(null)}
        >
          {/* Y grid + labels */}
          {Array.from({ length: TICKS + 1 }, (_, i) => {
            const val = i * yStep;
            const y   = toY(val);
            return (
              <g key={i}>
                <line x1={padL} x2={W - padR} y1={y} y2={y}
                  stroke={i === 0 ? '#d1d5db' : '#f0f1f3'} strokeWidth="1" />
                <text x={padL - 6} y={y + 4} textAnchor="end" fontSize="10" fill="#9ca3af">
                  {fmtNum(val)}
                </text>
              </g>
            );
          })}

          {/* Bars */}
          {data.map((d, i) => {
            const x0    = padL + i * groupW + gap;
            const isHov = hovered === i;
            const e     = safeN(d.earnings);
            const dep   = safeN(d.deposits);
            return (
              <g key={i} onMouseEnter={() => setHovered(i)} style={{ cursor: 'default' }}>
                {isHov && (
                  <rect x={padL + i * groupW} y={padT} width={groupW} height={innerH} fill="#f5f3ff" />
                )}
                {e > 0 && (
                  <rect x={x0} y={toY(e)} width={barW} height={toBarH(e)}
                    fill={isHov ? '#cc0614' : '#E80819'} rx="2" />
                )}
                {dep > 0 && (
                  <rect x={x0 + barW + gap} y={toY(dep)} width={barW} height={toBarH(dep)}
                    fill={isHov ? '#059669' : '#10b981'} rx="2" />
                )}
                <text
                  x={padL + i * groupW + groupW / 2} y={H - padB + 14}
                  textAnchor="middle" fontSize={n > 25 ? 8 : 10}
                  fill={isHov ? '#374151' : '#9ca3af'}
                  fontWeight={isHov ? '600' : '400'}
                >
                  {d.label}
                </text>
              </g>
            );
          })}

          {/* X baseline */}
          <line x1={padL} x2={W - padR} y1={padT + innerH} y2={padT + innerH}
            stroke="#e5e7eb" strokeWidth="1" />
        </svg>
      </div>

      {/* Legend */}
      <div className="mt-3 flex items-center gap-5" style={{ paddingLeft: `${padL}px` }}>
        <div className="flex items-center gap-2">
          <div className="h-3 w-3 rounded-sm" style={{ background: '#E80819' }} />
          <span className="text-xs text-gray-500">{t.chartEarnings}</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="h-3 w-3 rounded-sm bg-emerald-500" />
          <span className="text-xs text-gray-500">{t.chartDeposits}</span>
        </div>
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

interface AdminNotification {
  id: string;
  message: string;
  createdAt: string;
}

const DISMISSED_KEY = 'calendra_dismissed_notifications';

function loadDismissed(): Set<string> {
  try {
    const raw = localStorage.getItem(DISMISSED_KEY);
    return new Set(raw ? JSON.parse(raw) : []);
  } catch { return new Set(); }
}

function saveDismissed(ids: Set<string>) {
  try { localStorage.setItem(DISMISSED_KEY, JSON.stringify([...ids])); } catch { /* ignore */ }
}

export default function ClientDashboard() {
  const { t } = useLanguage();
  const warnings = useSetupWarnings();
  const [analytics, setAnalytics]      = useState<AnalyticsData | null>(null);
  const [loadingStats, setLoadingStats] = useState(true);
  const [loadingChart, setLoadingChart] = useState(false);
  const [chartPeriod, setChartPeriod]  = useState<ChartPeriod>('month');
  const [adminNotifications, setAdminNotifications] = useState<AdminNotification[]>([]);
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    const dismissed = loadDismissed();
    setDismissedIds(dismissed);
    fetch('/api/client/notifications')
      .then((r) => r.json())
      .then((json) => {
        if (json.success) setAdminNotifications(json.data ?? []);
      })
      .catch(() => {});
  }, []);

  function dismissNotification(id: string) {
    const next = new Set(dismissedIds);
    next.add(id);
    setDismissedIds(next);
    saveDismissed(next);
  }

  const fetchAnalytics = useCallback(async (period: ChartPeriod, isInitial = false) => {
    if (isInitial) setLoadingStats(true);
    else           setLoadingChart(true);
    try {
      const res  = await fetch(`/api/client/analytics?period=${period}`);
      const json = await res.json();
      if (json.success) setAnalytics(json.data as AnalyticsData);
    } finally {
      if (isInitial) setLoadingStats(false);
      else           setLoadingChart(false);
    }
  }, []);

  useEffect(() => { fetchAnalytics(chartPeriod, true); }, []); // eslint-disable-line

  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    if (!mounted) { setMounted(true); return; }
    fetchAnalytics(chartPeriod);
  }, [chartPeriod]); // eslint-disable-line

  if (loadingStats) {
    return (
      <div className="flex min-h-[300px] items-center justify-center p-8">
        <div className="h-8 w-8 animate-spin rounded-full border-b-2" style={{ borderColor: '#E80819' }} />
      </div>
    );
  }

  const stats         = analytics?.stats;
  const trends        = analytics?.trends;
  const chart         = analytics?.chart         ?? [];
  const todaySchedule = analytics?.todaySchedule ?? [];
  const upcomingDays  = analytics?.upcomingDays  ?? [];
  const topServices   = analytics?.topServices   ?? [];
  const metrics       = analytics?.metrics       ?? {
    totalAllTime: 0, cancelledCount: 0, completedCount: 0, cancellationRate: 0, completionRate: 0,
  };

  const periodLabel: Record<ChartPeriod, string> = {
    month: t.thisMonth,
    year:  t.thisYear,
    all:   t.allTime,
  };

  return (
    <div className="max-w-6xl space-y-4 sm:space-y-5 p-4 sm:p-6">

      {/* ── Page header + quick actions ─────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-3 sm:gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl shadow-sm"
            style={{ background: '#E80819' }}>
            <svg className="h-5 w-5 text-white" fill="none" viewBox="0 0 24 24"
              strokeWidth={2} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round"
                d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 9v7.5" />
            </svg>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900">{t.dashboard}</h1>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Link href="/client/schedule" className="flex-1 sm:flex-none">
            <button className="w-full flex items-center justify-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 sm:px-4 py-2 text-sm font-semibold text-gray-700 shadow-sm transition-shadow hover:shadow-md">
              <svg className="h-4 w-4 text-gray-500" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round"
                  d="M8.25 6.75h12M8.25 12h12m-12 5.25h12M3.75 6.75h.007v.008H3.75V6.75zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zM3.75 12h.007v.008H3.75V12zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm-.375 5.25h.007v.008H3.75v-.008zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z" />
              </svg>
              {t.schedule}
            </button>
          </Link>
          <Link href="/client/business/appointments" className="flex-1 sm:flex-none">
            <button
              className="w-full flex items-center justify-center gap-1.5 rounded-xl px-3 sm:px-4 py-2 text-sm font-bold text-white shadow-sm transition-opacity hover:opacity-90"
              style={{ background: '#E80819' }}>
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
              </svg>
              <span className="truncate">{t.addAppointment}</span>
            </button>
          </Link>
        </div>
      </div>

      {/* ── Admin notification banners ───────────────────── */}
      {adminNotifications
        .filter((n) => !dismissedIds.has(n.id))
        .map((n) => (
          <div key={n.id} className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
            <svg className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <p className="flex-1 text-sm text-amber-800">{n.message}</p>
            <button
              onClick={() => dismissNotification(n.id)}
              className="shrink-0 text-xs font-medium text-amber-600 hover:text-amber-800 transition-colors whitespace-nowrap"
            >
              {t.dismissNotification ?? 'Dismiss'}
            </button>
          </div>
        ))}

      {/* ── Setup warning banners ────────────────────────── */}
      {(warnings.noHours || warnings.noActiveStaff || warnings.noServices) && (
        <div className="space-y-2">
          {warnings.noHours && (
            <div className="flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
              <svg className="w-4 h-4 text-amber-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <p className="flex-1 text-sm text-amber-800">{t.warnNoHours}</p>
              <Link href="/client/config/availability" className="text-xs font-semibold text-amber-700 hover:text-amber-900 whitespace-nowrap transition-colors">
                {t.warnNoHoursAction} →
              </Link>
            </div>
          )}
          {warnings.noActiveStaff && (
            <div className="flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
              <svg className="w-4 h-4 text-amber-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <p className="flex-1 text-sm text-amber-800">{t.warnNoActiveStaff}</p>
              <Link href="/client/business/employees" className="text-xs font-semibold text-amber-700 hover:text-amber-900 whitespace-nowrap transition-colors">
                {t.warnNoActiveStaffAction} →
              </Link>
            </div>
          )}
          {warnings.noServices && (
            <div className="flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
              <svg className="w-4 h-4 text-amber-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <p className="flex-1 text-sm text-amber-800">{t.warnNoServices}</p>
              <Link href="/client/config/services" className="text-xs font-semibold text-amber-700 hover:text-amber-900 whitespace-nowrap transition-colors">
                {t.warnNoServicesAction} →
              </Link>
            </div>
          )}
        </div>
      )}

      {/* ── Today hero ──────────────────────────────────── */}
      <TodayHero
        stats={stats?.today ?? EMPTY_STATS}
        trend={trends?.todayVsYesterday}
        t={t}
      />

      {/* ── Quick metrics strip ──────────────────────────── */}
      {metrics.totalAllTime > 0 && <QuickMetrics metrics={metrics} t={t} />}

      {/* ── Upcoming week ────────────────────────────────── */}
      {upcomingDays.length > 0 && <UpcomingWeekStrip days={upcomingDays} t={t} />}

      {/* ── Today schedule (2/3) + Top services (1/3) ─── */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <TodaySchedule bookings={todaySchedule} t={t} />
        </div>
        <div>
          <TopServicesCard services={topServices} t={t} />
        </div>
      </div>

      {/* ── Bookings & Earnings ───────────────────────────── */}
      <section>
        <h2 className="mb-3 text-[11px] font-bold uppercase tracking-widest" style={{ color: '#E80819' }}>
          {t.bookingsAndEarnings}
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <BookingCard
            label={t.thisMonth}
            stats={stats?.month ?? EMPTY_STATS}
            countTrend={trends?.monthCountVsLast}
            earningsTrend={trends?.monthEarningsVsLast}
            trendLabel={t.vsLastMonth}
            t={t}
          />
          <BookingCard
            label={t.thisYear}
            stats={stats?.year ?? EMPTY_STATS}
            countTrend={trends?.yearCountVsLast}
            earningsTrend={trends?.yearEarningsVsLast}
            trendLabel={t.vsLastYear}
            t={t}
          />
        </div>
      </section>

      {/* ── Deposits ─────────────────────────────────────── */}
      <section>
        <h2 className="mb-3 text-[11px] font-bold uppercase tracking-widest text-emerald-700">
          {t.depositsCollectedTitle}
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <DepositCard label={t.thisMonth} stats={stats?.month ?? EMPTY_STATS} t={t} />
          <DepositCard label={t.thisYear}  stats={stats?.year  ?? EMPTY_STATS} t={t} />
        </div>
      </section>

      {/* ── Earnings chart ───────────────────────────────── */}
      <section className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-[11px] font-bold uppercase tracking-widest" style={{ color: '#E80819' }}>
            {t.earningsChart}
          </h2>
          <div className="flex gap-1.5">
            {(['month', 'year', 'all'] as ChartPeriod[]).map(p => (
              <button
                key={p}
                onClick={() => setChartPeriod(p)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  chartPeriod === p ? 'text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
                style={chartPeriod === p ? { background: '#E80819' } : undefined}
              >
                {periodLabel[p]}
              </button>
            ))}
          </div>
        </div>

        {loadingChart ? (
          <div className="flex h-36 items-center justify-center">
            <div className="h-6 w-6 animate-spin rounded-full border-b-2" style={{ borderColor: '#E80819' }} />
          </div>
        ) : (
          <EarningsChart data={chart} t={t} />
        )}
      </section>

    </div>
  );
}
