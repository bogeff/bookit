'use client';

import { useState, useEffect, useCallback, useRef, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { Badge } from '@bookit/ui';
import type { BookingStatus } from '@bookit/types';
import { useLanguage } from '@/contexts/LanguageContext';

interface AppointmentItem {
  id: string;
  startsAt: string;
  status: BookingStatus;
  depositAmount: number | null;
  customerName: string | null;
  customerPhone: string;
  serviceName: string;
  businessName: string;
  businessId: string;
}

const INITIAL_LIMIT = 50;
const MORE_LIMIT = 20;

const bookingStatusColor: Record<BookingStatus, 'gray' | 'green' | 'yellow' | 'red' | 'blue' | 'orange'> = {
  pending:   'yellow',
  confirmed: 'green',
  cancelled: 'red',
  no_show:   'orange',
  completed: 'blue',
};

function formatDate(iso: string) {
  return new Date(iso).toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatMKD(amount: number | null) {
  if (!amount) return null;
  return `${amount.toLocaleString()} MKD`;
}

/* ─────────────────────────────────────────
   Inner content — uses useSearchParams
───────────────────────────────────────── */
function CustomersContent() {
  const { t } = useLanguage();
  const searchParams = useSearchParams();
  const router = useRouter();

  const q = searchParams.get('q') ?? '';
  const showPast = searchParams.get('past') === '1';

  const [items, setItems] = useState<AppointmentItem[]>([]);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [inputVal, setInputVal] = useState(q);

  const sentinelRef = useRef<HTMLDivElement>(null);
  const itemsLengthRef = useRef(0);
  const loadingMoreRef = useRef(false);

  // Keep itemsLengthRef in sync
  useEffect(() => { itemsLengthRef.current = items.length; }, [items]);

  // Translated status label
  function statusLabel(status: BookingStatus): string {
    switch (status) {
      case 'confirmed': return t.bookingStatusConfirmed ?? 'Confirmed';
      case 'pending':   return t.bookingStatusPending   ?? 'Pending';
      case 'cancelled': return t.bookingStatusCancelled ?? 'Cancelled';
      case 'no_show':   return t.bookingStatusNoShow    ?? 'No Show';
      case 'completed': return t.bookingStatusCompleted ?? 'Completed';
      default:          return status;
    }
  }

  function buildHref(overrides: Record<string, string>) {
    const qs = new URLSearchParams();
    const merged = { q, past: showPast ? '1' : '0', ...overrides };
    if (merged.q) qs.set('q', merged.q);
    if (merged.past === '1') qs.set('past', '1');
    const str = qs.toString();
    return `/internal/customers${str ? `?${str}` : ''}`;
  }

  // Initial / reset load when q or showPast changes
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setItems([]);
    setHasMore(false);
    setTotal(0);

    const qs = new URLSearchParams();
    if (q) qs.set('q', q);
    if (!showPast) qs.set('upcoming', '1');
    qs.set('limit', String(INITIAL_LIMIT));
    qs.set('offset', '0');

    fetch(`/api/v1/internal/appointments?${qs.toString()}`)
      .then((r) => r.json())
      .then((d) => {
        if (cancelled) return;
        setItems(d.items ?? []);
        setTotal(d.total ?? 0);
        setHasMore(d.hasMore ?? false);
      })
      .catch(() => { if (!cancelled) setItems([]); })
      .finally(() => { if (!cancelled) setLoading(false); });

    return () => { cancelled = true; };
  }, [q, showPast]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep input in sync when URL changes
  useEffect(() => { setInputVal(q); }, [q]);

  // Load more
  const loadMore = useCallback(() => {
    if (loadingMoreRef.current || !hasMore) return;
    loadingMoreRef.current = true;
    setLoadingMore(true);

    const offset = itemsLengthRef.current;
    const qs = new URLSearchParams();
    if (q) qs.set('q', q);
    if (!showPast) qs.set('upcoming', '1');
    qs.set('limit', String(MORE_LIMIT));
    qs.set('offset', String(offset));

    fetch(`/api/v1/internal/appointments?${qs.toString()}`)
      .then((r) => r.json())
      .then((d) => {
        setItems((prev) => [...prev, ...(d.items ?? [])]);
        setTotal(d.total ?? 0);
        setHasMore(d.hasMore ?? false);
      })
      .catch(() => {})
      .finally(() => {
        loadingMoreRef.current = false;
        setLoadingMore(false);
      });
  }, [hasMore, q, showPast]);

  // IntersectionObserver — reconnects whenever loadMore changes
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => { if (entries[0].isIntersecting) loadMore(); },
      { rootMargin: '200px', threshold: 0 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [loadMore]);

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    router.push(buildHref({ q: inputVal }));
  }

  return (
    <div className="p-6 sm:p-8 max-w-7xl mx-auto">
      {/* Page header */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">{t.allCustomersTitle}</h1>
        <p className="mt-0.5 text-sm text-gray-500">
          {t.allCustomersDesc}
          {!loading && total > 0 ? ` ${total} ${total !== 1 ? t.results ?? 'results' : t.result ?? 'result'}.` : ''}
        </p>
      </div>

      {/* Controls */}
      <div className="flex flex-col sm:flex-row gap-3 mb-5">
        <form onSubmit={handleSearch} className="flex gap-2 flex-1 sm:max-w-sm">
          <div className="relative flex-1">
            <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              value={inputVal}
              onChange={(e) => setInputVal(e.target.value)}
              placeholder={t.searchByNameOrPhone}
              className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-gray-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent placeholder-gray-400"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2.5 rounded-xl bg-gray-900 text-white text-sm font-medium hover:bg-gray-800 transition-colors"
          >
            {t.searchBtn}
          </button>
        </form>

        {/* Past toggle */}
        <Link
          href={buildHref({ past: showPast ? '0' : '1' })}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-medium transition-all ${
            showPast
              ? 'bg-indigo-600 border-indigo-600 text-white shadow-sm'
              : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'
          }`}
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          {showPast ? t.hidingPastLabel : t.showPastToggleLabel}
        </Link>
      </div>

      {/* Mobile card list */}
      <div className="sm:hidden space-y-2">
        {loading
          ? [...Array(4)].map((_, i) => <div key={i} className="h-28 bg-gray-100 rounded-2xl animate-pulse" />)
          : items.map((a) => (
            <div key={a.id} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-gray-900 truncate">{a.customerName ?? t.guestLabel}</p>
                  <p className="text-xs text-gray-400">{a.customerPhone}</p>
                </div>
                <Badge color={bookingStatusColor[a.status]}>{statusLabel(a.status)}</Badge>
              </div>
              <div className="mt-2 space-y-0.5 text-xs text-gray-500">
                <p><span className="font-medium text-gray-700">{a.businessName}</span></p>
                <p>{a.serviceName}</p>
                <p>{formatDate(a.startsAt)}</p>
              </div>
              {a.depositAmount ? (
                <div className="mt-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-xs font-medium">
                  <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  {formatMKD(a.depositAmount)} {t.depositBadgeLabel}
                </div>
              ) : (
                <div className="mt-2 inline-flex items-center px-2 py-0.5 rounded-full bg-gray-50 text-gray-400 text-xs">
                  {t.noDepositLabel}
                </div>
              )}
            </div>
          ))}
        {!loading && items.length === 0 && (
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm px-6 py-16 text-center">
            <svg className="w-10 h-10 text-gray-200 mx-auto mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
            <p className="text-sm text-gray-400">{t.noAppointmentsFound}</p>
            {!showPast && (
              <Link
                href={buildHref({ past: '1' })}
                className="mt-2 inline-block text-sm text-indigo-600 hover:underline underline-offset-2"
              >
                {t.tryShowingPast}
              </Link>
            )}
          </div>
        )}
      </div>

      {/* Desktop table */}
      <div className="hidden sm:block bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100 bg-gray-50/50">
                <th className="px-5 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">{t.customerCol}</th>
                <th className="px-5 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">{t.phoneCol}</th>
                <th className="px-5 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">{t.businessCol}</th>
                <th className="px-5 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">{t.serviceCol}</th>
                <th className="px-5 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">{t.dateTimeCol}</th>
                <th className="px-5 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">{t.depositCol}</th>
                <th className="px-5 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">{t.statusCol}</th>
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
              ) : (
                <>
                  {items.map((a) => (
                    <tr key={a.id} className="hover:bg-gray-50/60 transition-colors duration-100">
                      <td className="px-5 py-4">
                        <p className="font-medium text-gray-900">{a.customerName ?? t.guestLabel}</p>
                      </td>
                      <td className="px-5 py-4 text-gray-500 tabular-nums">{a.customerPhone}</td>
                      <td className="px-5 py-4">
                        <Link
                          href={`/internal/registrations/${a.businessId}`}
                          className="text-indigo-600 hover:text-indigo-800 hover:underline underline-offset-2 font-medium"
                        >
                          {a.businessName}
                        </Link>
                      </td>
                      <td className="px-5 py-4 text-gray-600">{a.serviceName}</td>
                      <td className="px-5 py-4 text-gray-500 whitespace-nowrap tabular-nums">
                        {formatDate(a.startsAt)}
                      </td>
                      <td className="px-5 py-4">
                        {a.depositAmount ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-xs font-medium">
                            <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                            </svg>
                            {formatMKD(a.depositAmount)}
                          </span>
                        ) : (
                          <span className="text-xs text-gray-400">–</span>
                        )}
                      </td>
                      <td className="px-5 py-4">
                        <Badge color={bookingStatusColor[a.status]}>{statusLabel(a.status)}</Badge>
                      </td>
                    </tr>
                  ))}
                  {items.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-5 py-16 text-center">
                        <svg className="w-10 h-10 text-gray-200 mx-auto mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                        </svg>
                        <p className="text-sm text-gray-400">{t.noAppointmentsFound}</p>
                        {!showPast && (
                          <Link
                            href={buildHref({ past: '1' })}
                            className="mt-2 inline-block text-sm text-indigo-600 hover:underline underline-offset-2"
                          >
                            {t.tryShowingPast}
                          </Link>
                        )}
                      </td>
                    </tr>
                  )}
                </>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Infinite scroll sentinel + load-more indicator */}
      <div ref={sentinelRef} className="h-1" />
      {loadingMore && (
        <div className="mt-4 flex justify-center">
          <svg className="w-5 h-5 text-indigo-400 animate-spin" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4l3-3-3-3v4a8 8 0 00-8 8h4z" />
          </svg>
        </div>
      )}
    </div>
  );
}

/* ─────────────────────────────────────────
   Outer page — wraps in Suspense (required
   by Next.js when useSearchParams is used)
───────────────────────────────────────── */
export default function CustomersPage() {
  return (
    <Suspense fallback={
      <div className="p-6 sm:p-8 max-w-7xl mx-auto">
        <div className="h-8 w-40 bg-gray-100 rounded-xl animate-pulse mb-6" />
        <div className="space-y-2">
          {[...Array(5)].map((_, i) => <div key={i} className="h-14 bg-gray-100 rounded-2xl animate-pulse" />)}
        </div>
      </div>
    }>
      <CustomersContent />
    </Suspense>
  );
}
