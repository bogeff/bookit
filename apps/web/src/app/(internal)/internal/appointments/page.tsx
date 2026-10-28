'use client';

import { useState, useEffect, useCallback, useRef, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { Badge } from '@bookit/ui';
import type { BookingStatus } from '@bookit/types';
import { mkLocalToUtc } from '@bookit/utils';
import { useLanguage } from '@/contexts/LanguageContext';
import DatePicker from '@/components/DatePicker';

interface AppointmentItem {
  id: string;
  startsAt: string;
  bookedAt: string;
  status: BookingStatus;
  depositAmount: number | null;
  servicePrice: number | null;
  customerName: string | null;
  customerPhone: string;
  serviceName: string;
  staffName: string | null;
  businessName: string;
  businessId: string;
  bookingToken: string | null;
  cancellationInitiator: string | null;
}

const INITIAL_LIMIT = 50;
const MORE_LIMIT = 20;

const MK_DATE_FMT = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
  timeZone: 'Europe/Skopje',
});

function formatDate(iso: string) {
  return MK_DATE_FMT.format(new Date(iso));
}

function formatPhone(phone: string): string {
  // Format E.164 +389XXXXXXXX → +389 XX XXX XXX
  const match = phone.match(/^(\+389)(\d{2})(\d{3})(\d{3})$/);
  if (match) return `${match[1]} ${match[2]} ${match[3]} ${match[4]}`;
  return phone;
}

function isAppointmentDone(status: BookingStatus, startsAt: string): boolean {
  if (status === 'cancelled' || status === 'no_show') return false;
  if (status === 'completed') return true;
  return new Date(startsAt) < new Date();
}

interface EditForm {
  customerName: string;
  customerPhone: string;
  date: string;
  time: string;
  notes: string;
}

/* ─────────────────────────────────────────
   Inner content — uses useSearchParams
───────────────────────────────────────── */
function AppointmentsContent() {
  const { t } = useLanguage();
  const searchParams = useSearchParams();
  const router = useRouter();

  const q              = searchParams.get('q')        ?? '';
  const showPast       = searchParams.get('past')     === '1';
  const businessParam  = searchParams.get('business') ?? '';
  const dateFromParam  = searchParams.get('from')     ?? '';
  const dateToParam    = searchParams.get('to')       ?? '';

  const [items, setItems]           = useState<AppointmentItem[]>([]);
  const [total, setTotal]           = useState(0);
  const [hasMore, setHasMore]       = useState(false);
  const [loading, setLoading]       = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [inputVal, setInputVal]     = useState(q);

  // Business filter dropdown
  const [businessOpen, setBusinessOpen]       = useState(false);
  const [businessInput, setBusinessInput]     = useState(businessParam);
  const businessDropdownRef = useRef<HTMLDivElement>(null);

  // Date range local state (committed to URL immediately on DatePicker change)
  const [dateFrom, setDateFrom] = useState(dateFromParam);
  const [dateTo,   setDateTo]   = useState(dateToParam);

  // Cancel modal state
  const [cancelModalId, setCancelModalId] = useState<string | null>(null);
  const [cancelSendSms, setCancelSendSms] = useState(true);
  const [cancelSmsMessage, setCancelSmsMessage] = useState('');
  const [cancelSending, setCancelSending] = useState(false);

  // Edit modal state
  const [editModalItem, setEditModalItem] = useState<AppointmentItem | null>(null);
  const [editForm, setEditForm]           = useState<EditForm>({ customerName: '', customerPhone: '', date: '', time: '', notes: '' });
  const [editSaving, setEditSaving]       = useState(false);
  const [editError, setEditError]         = useState<string | null>(null);

  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const sentinelRef       = useRef<HTMLDivElement>(null);
  const itemsLengthRef    = useRef(0);
  const loadingMoreRef    = useRef(false);

  useEffect(() => { itemsLengthRef.current = items.length; }, [items]);

  // Close business dropdown on outside click
  useEffect(() => {
    function onMouseDown(e: MouseEvent) {
      if (businessDropdownRef.current && !businessDropdownRef.current.contains(e.target as Node)) {
        setBusinessOpen(false);
      }
    }
    if (businessOpen) document.addEventListener('mousedown', onMouseDown);
    return () => document.removeEventListener('mousedown', onMouseDown);
  }, [businessOpen]);

  // Close three-dot menu on outside click
  useEffect(() => {
    if (!openMenuId) return;
    function onMouseDown(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpenMenuId(null);
      }
    }
    document.addEventListener('mousedown', onMouseDown);
    return () => document.removeEventListener('mousedown', onMouseDown);
  }, [openMenuId]);

  // Sync local inputs when URL changes (e.g. browser back/forward)
  useEffect(() => { setInputVal(q); }, [q]);
  useEffect(() => { setBusinessInput(businessParam); }, [businessParam]);
  useEffect(() => { setDateFrom(dateFromParam); }, [dateFromParam]);
  useEffect(() => { setDateTo(dateToParam); }, [dateToParam]);

  function buildHref(overrides: Record<string, string>) {
    const qs = new URLSearchParams();
    const merged = {
      q,
      past: showPast ? '1' : '0',
      business: businessParam,
      from: dateFromParam,
      to: dateToParam,
      ...overrides,
    };
    if (merged.q)        qs.set('q',        merged.q);
    if (merged.past === '1') qs.set('past', '1');
    if (merged.business) qs.set('business', merged.business);
    if (merged.from)     qs.set('from',     merged.from);
    if (merged.to)       qs.set('to',       merged.to);
    const str = qs.toString();
    return `/internal/appointments${str ? `?${str}` : ''}`;
  }

  // Initial / reset load
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setItems([]);
    setHasMore(false);
    setTotal(0);

    const qs = new URLSearchParams();
    if (q) qs.set('q', q);
    if (!showPast && !dateFromParam && !dateToParam) qs.set('upcoming', '1');
    if (businessParam) qs.set('businessFilter', businessParam);
    if (dateFromParam) qs.set('dateFrom', dateFromParam);
    if (dateToParam)   qs.set('dateTo',   dateToParam);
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
  }, [q, showPast, businessParam, dateFromParam, dateToParam]); // eslint-disable-line react-hooks/exhaustive-deps

  // Debounced customer search
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  function handleSearchInput(value: string) {
    setInputVal(value);
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    searchDebounceRef.current = setTimeout(() => {
      router.push(buildHref({ q: value }));
    }, 350);
  }

  // Debounced business filter
  const businessDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  function handleBusinessInput(value: string) {
    setBusinessInput(value);
    if (businessDebounceRef.current) clearTimeout(businessDebounceRef.current);
    businessDebounceRef.current = setTimeout(() => {
      router.push(buildHref({ business: value }));
    }, 350);
  }

  // Load more (infinite scroll)
  const loadMore = useCallback(() => {
    if (loadingMoreRef.current || !hasMore) return;
    loadingMoreRef.current = true;
    setLoadingMore(true);

    const offset = itemsLengthRef.current;
    const qs = new URLSearchParams();
    if (q) qs.set('q', q);
    if (!showPast && !dateFromParam && !dateToParam) qs.set('upcoming', '1');
    if (businessParam) qs.set('businessFilter', businessParam);
    if (dateFromParam) qs.set('dateFrom', dateFromParam);
    if (dateToParam)   qs.set('dateTo',   dateToParam);
    qs.set('limit',  String(MORE_LIMIT));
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
  }, [hasMore, q, showPast, businessParam, dateFromParam, dateToParam]); // eslint-disable-line react-hooks/exhaustive-deps

  // IntersectionObserver for infinite scroll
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

  function openEdit(a: AppointmentItem) {
    // Parse date/time from ISO string in Europe/Skopje
    const d = new Date(a.startsAt);
    const dateStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Skopje', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
    const timeStr = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Skopje', hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
    setEditForm({ customerName: a.customerName ?? '', customerPhone: a.customerPhone, date: dateStr, time: timeStr, notes: '' });
    setEditError(null);
    setEditModalItem(a);
  }

  async function handleEdit() {
    if (!editModalItem) return;
    setEditSaving(true);
    setEditError(null);
    try {
      const res = await fetch(`/api/v1/internal/appointments/${editModalItem.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: editForm.customerName,
          customerPhone: editForm.customerPhone,
          date: editForm.date,
          time: editForm.time,
          notes: editForm.notes || undefined,
        }),
      });
      const json = await res.json();
      // Moving an appointment into an occupied slot is refused unless the
      // business allows double-booking (→ DISC-18). The modal used to close on
      // every response, success or not, so a refusal looked like a save that
      // had simply declined to move anything — keep it open and say why.
      if (!json.success) {
        setEditError(json.error?.code === 'SLOT_CONFLICT'
          ? (t.slotAlreadyBooked ?? 'This time slot is already booked.')
          : (t.appointmentSaveFailed ?? 'Failed to save appointment'));
        return;
      }
      // Rebuild startsAt the same way the API does, so the optimistic row shows
      // the instant that was actually stored. new Date(y, mo - 1, d, h, min) read
      // the *viewer's* timezone, so the row was only right for an admin sitting
      // in Skopje. → FIX-22
      const newStart = mkLocalToUtc(editForm.date, editForm.time).toISOString();
      setItems((prev) => prev.map((a) => a.id === editModalItem.id
        ? { ...a, customerName: editForm.customerName || null, customerPhone: editForm.customerPhone, startsAt: newStart }
        : a
      ));
      setEditModalItem(null);
    } catch {
      setEditError(t.appointmentSaveFailed ?? 'Failed to save appointment');
    } finally {
      setEditSaving(false);
    }
  }

  async function handleCancel(id: string) {
    setCancelSending(true);
    try {
      await fetch(`/api/v1/internal/appointments/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: 'cancelled',
          cancellationInitiator: 'business',
          sendSmsNotification: cancelSendSms,
        }),
      });
      setItems((prev) => prev.map((a) => a.id === id ? { ...a, status: 'cancelled' as BookingStatus, cancellationInitiator: 'business' } : a));
    } finally {
      setCancelSending(false);
      setCancelModalId(null);
      setCancelSendSms(true);
      setCancelSmsMessage('');
    }
  }

  function statusDisplay(a: AppointmentItem): { label: string; color: 'gray' | 'green' | 'yellow' | 'red' | 'blue' | 'orange' } {
    if (a.status === 'cancelled') {
      if (a.cancellationInitiator === 'business') {
        return { label: t.bookingStatusCancelledWithNotif ?? 'Cancelled with notification', color: 'red' };
      }
      if (a.cancellationInitiator === 'customer') {
        return { label: t.bookingStatusCancelledWithoutNotif ?? 'Cancelled without notification', color: 'red' };
      }
      return { label: t.bookingStatusCancelled ?? 'Cancelled', color: 'red' };
    }
    if (a.status === 'no_show')   return { label: t.bookingStatusNoShow    ?? 'No Show',   color: 'orange' };
    if (isAppointmentDone(a.status, a.startsAt)) return { label: t.bookingStatusDone ?? 'Done', color: 'gray' };
    return { label: t.bookingStatusConfirmed ?? 'Confirmed', color: 'green' };
  }

  const hasDateFilter = !!(dateFrom || dateTo);

  return (
    <div className="p-6 sm:p-8">
      {/* Result count — always rendered so layout stays stable */}
      <p className="text-sm text-gray-500 mb-3 min-h-[1.25rem]">
        {!loading && `${t.allCustomersDesc ?? 'All appointments across the platform.'} ${total} ${total !== 1 ? t.resultsLabel ?? 'results' : t.resultLabel ?? 'result'}.`}
      </p>

      {/* Controls row */}
      <div className="flex flex-wrap items-center gap-3 mb-5">

        {/* Customer name / phone search */}
        <div className="relative w-full sm:w-auto sm:flex-1 sm:max-w-xs">
          <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            value={inputVal}
            onChange={(e) => handleSearchInput(e.target.value)}
            placeholder={t.searchByNameOrPhone}
            className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-gray-200 bg-white text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#E80819] focus:border-transparent placeholder-gray-400"
          />
        </div>

        {/* Business filter dropdown */}
        <div className="relative" ref={businessDropdownRef}>
          <button
            type="button"
            onClick={() => setBusinessOpen((v) => !v)}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-medium transition-all ${
              businessParam
                ? 'bg-[#E80819] border-[#E80819] text-white shadow-sm'
                : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'
            }`}
          >
            <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-2 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
            </svg>
            <span className="max-w-[120px] truncate">
              {businessParam || (t.businessCol ?? 'Business')}
            </span>
            {businessParam && (
              <span
                role="button"
                tabIndex={0}
                aria-label="Clear business filter"
                onClick={(e) => { e.stopPropagation(); router.push(buildHref({ business: '' })); }}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.stopPropagation(); router.push(buildHref({ business: '' })); }}}
                className="ml-1 leading-none hover:opacity-70"
              >
                ×
              </span>
            )}
          </button>

          {businessOpen && (
            <div className="absolute top-full mt-1 left-0 z-20 w-64 bg-white rounded-xl border border-gray-200 shadow-lg p-2">
              <div className="relative">
                <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                <input
                  autoFocus
                  value={businessInput}
                  onChange={(e) => handleBusinessInput(e.target.value)}
                  placeholder={t.searchByBusinessName ?? 'Search by business name…'}
                  className="w-full pl-9 pr-3 py-2 rounded-lg border border-gray-200 bg-gray-50 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#E80819] focus:border-transparent placeholder-gray-400"
                />
              </div>
            </div>
          )}
        </div>

        {/* Date range */}
        <div className="flex items-center gap-2">
          <DatePicker
            value={dateFrom}
            onChange={(v) => { setDateFrom(v); router.push(buildHref({ from: v })); }}
            placeholder={t.dateFromPlaceholder ?? 'From'}
            className="w-36"
          />
          <span className="text-gray-400 text-sm select-none">–</span>
          <DatePicker
            value={dateTo}
            onChange={(v) => { setDateTo(v); router.push(buildHref({ to: v })); }}
            placeholder={t.dateToPlaceholder ?? 'To'}
            className="w-36"
            minDate={dateFrom || undefined}
          />
          {hasDateFilter && (
            <button
              type="button"
              onClick={() => router.push(buildHref({ from: '', to: '' }))}
              className="text-xs text-gray-400 hover:text-gray-600 underline underline-offset-2"
            >
              {t.clear ?? 'Clear'}
            </button>
          )}
        </div>

        {/* Past toggle — pushed to the right on sm+ */}
        <Link
          href={buildHref({ past: showPast ? '0' : '1' })}
          className={`sm:ml-auto inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-medium transition-all ${
            showPast
              ? 'bg-[#E80819] border-[#E80819] text-white shadow-sm'
              : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'
          }`}
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          {showPast ? t.hidingPastLabel : t.showPastToggleLabel}
        </Link>
      </div>

      {/* ── Mobile card list ── */}
      <div className="sm:hidden space-y-2">
        {loading
          ? [...Array(4)].map((_, i) => <div key={i} className="h-28 bg-gray-100 rounded-2xl animate-pulse" />)
          : items.map((a) => {
              const sd = statusDisplay(a);
              const canAct = a.status !== 'cancelled' && a.status !== 'no_show' && !isAppointmentDone(a.status, a.startsAt);
              return (
                <div key={a.id} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-gray-900 truncate">{a.customerName ?? t.guestLabel}</p>
                      <p className="text-xs text-gray-400">{formatPhone(a.customerPhone)}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Badge color={sd.color}>{sd.label}</Badge>
                      {canAct && (
                        <div className="relative" ref={openMenuId === a.id ? menuRef : undefined}>
                          <button
                            onClick={() => setOpenMenuId((v) => v === a.id ? null : a.id)}
                            className="flex items-center justify-center w-8 h-8 rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 5v.01M12 12v.01M12 19v.01" />
                            </svg>
                          </button>
                          {openMenuId === a.id && (
                            <div className="absolute right-0 top-full mt-1 z-20 w-40 bg-white rounded-xl border border-gray-200 shadow-lg py-1 text-sm">
                              <button
                                onClick={() => { setOpenMenuId(null); openEdit(a); }}
                                className="w-full flex items-center gap-2 px-3 py-2 text-gray-700 hover:bg-gray-50"
                              >
                                <svg className="w-3.5 h-3.5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                                </svg>
                                {t.updateAppointment ?? 'Edit'}
                              </button>
                              <button
                                onClick={() => { setOpenMenuId(null); setCancelModalId(a.id); }}
                                className="w-full flex items-center gap-2 px-3 py-2 text-red-600 hover:bg-red-50"
                              >
                                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                </svg>
                                {t.cancel}
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="mt-2 space-y-0.5 text-xs text-gray-500">
                    <p>
                      <Link
                        href={`/internal/registrations/${a.businessId}`}
                        className="font-medium text-gray-700 hover:text-[#E80819]"
                      >
                        {a.businessName}
                      </Link>
                    </p>
                    <p>{a.serviceName}{a.staffName ? ` · ${t.withStaff ?? 'with'} ${a.staffName}` : ''}</p>
                    <p>{formatDate(a.startsAt)}</p>
                    {a.depositAmount != null && a.depositAmount > 0 && (
                      <p>💰 {a.depositAmount} МКД</p>
                    )}
                    {a.bookingToken && (
                      <p className="text-gray-400 font-mono">{a.bookingToken}</p>
                    )}
                  </div>
                </div>
              );
            })}
        {!loading && items.length === 0 && (
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm px-6 py-16 text-center">
            <svg className="w-10 h-10 text-gray-200 mx-auto mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
            <p className="text-sm text-gray-400">{t.noAppointmentsFound}</p>
            {!showPast && (
              <Link href={buildHref({ past: '1' })} className="mt-2 inline-block text-sm text-[#E80819] hover:underline underline-offset-2">
                {t.tryShowingPast}
              </Link>
            )}
          </div>
        )}
      </div>

      {/* ── Desktop table ── */}
      <div className="hidden sm:block bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full table-fixed text-sm">
            <thead>
              <tr className="border-b border-gray-100 bg-gray-50/50">
                <th className="w-[18%] px-5 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">{t.customerCol}</th>
                <th className="w-[22%] px-5 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">{t.atCol ?? 'At'}</th>
                <th className="w-[20%] px-5 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">{t.serviceCol}</th>
                <th className="w-[10%] px-5 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">{t.priceCol ?? 'Price'}</th>
                <th className="w-[18%] px-5 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">{t.bookedOnCol ?? 'Booked On'}</th>
                <th className="w-[10%] px-5 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">{t.statusCol}</th>
                <th className="w-[8%]" />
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
                  {items.map((a) => {
                    const sd = statusDisplay(a);
                    const canAct = a.status !== 'cancelled' && a.status !== 'no_show' && !isAppointmentDone(a.status, a.startsAt);
                    return (
                      <tr key={a.id} className="hover:bg-gray-50/60 transition-colors duration-100">

                        {/* CUSTOMER: name + phone */}
                        <td className="px-5 py-4">
                          <p className="font-medium text-gray-900">{a.customerName ?? t.guestLabel}</p>
                          <p className="text-xs text-gray-400 mt-0.5 tabular-nums">{formatPhone(a.customerPhone)}</p>
                        </td>

                        {/* AT: business name link + appointment date/time */}
                        <td className="px-5 py-4">
                          <Link
                            href={`/internal/registrations/${a.businessId}`}
                            className="text-[#E80819] hover:text-[#cc0614] hover:underline underline-offset-2 font-medium"
                          >
                            {a.businessName}
                          </Link>
                          <p className="text-xs text-gray-400 mt-0.5 whitespace-nowrap tabular-nums">{formatDate(a.startsAt)}</p>
                        </td>

                        {/* SERVICE: service name + staff name */}
                        <td className="px-5 py-4">
                          <p className="text-gray-700">{a.serviceName}</p>
                          {a.staffName && (
                            <p className="text-xs text-gray-400 mt-0.5">{t.withStaff ?? 'with'} {a.staffName}</p>
                          )}
                        </td>

                        {/* PRICE: service price + deposit */}
                        <td className="px-5 py-4">
                          {a.servicePrice != null && a.servicePrice > 0
                            ? <p className="text-gray-700 tabular-nums">{a.servicePrice} МКД</p>
                            : <p className="text-gray-300">—</p>
                          }
                          {a.depositAmount != null && a.depositAmount > 0 && (
                            <p className="text-xs text-gray-400 mt-0.5 tabular-nums">💰 {a.depositAmount} МКД</p>
                          )}
                        </td>

                        {/* BOOKED ON: timestamp + booking code if set */}
                        <td className="px-5 py-4">
                          <p className="text-xs text-gray-500 tabular-nums whitespace-nowrap">{formatDate(a.bookedAt)}</p>
                          {a.bookingToken && (
                            <p className="text-xs text-gray-400 mt-0.5 font-mono">{a.bookingToken}</p>
                          )}
                        </td>

                        {/* STATUS */}
                        <td className="px-5 py-4">
                          <Badge color={sd.color}>{sd.label}</Badge>
                        </td>

                        {/* ACTIONS */}
                        <td className="pr-4 py-4">
                          {canAct && (
                            <div className="relative flex justify-end" ref={openMenuId === a.id ? menuRef : undefined}>
                              <button
                                onClick={() => setOpenMenuId((v) => v === a.id ? null : a.id)}
                                className="flex items-center justify-center w-8 h-8 rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50 transition-colors"
                              >
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 5v.01M12 12v.01M12 19v.01" />
                                </svg>
                              </button>
                              {openMenuId === a.id && (
                                <div className="absolute right-0 top-full mt-1 z-20 w-40 bg-white rounded-xl border border-gray-200 shadow-lg py-1 text-sm">
                                  <button
                                    onClick={() => { setOpenMenuId(null); openEdit(a); }}
                                    className="w-full flex items-center gap-2 px-3 py-2 text-gray-700 hover:bg-gray-50 transition-colors"
                                  >
                                    <svg className="w-3.5 h-3.5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                                    </svg>
                                    {t.updateAppointment ?? 'Edit'}
                                  </button>
                                  <button
                                    onClick={() => { setOpenMenuId(null); setCancelModalId(a.id); }}
                                    className="w-full flex items-center gap-2 px-3 py-2 text-red-600 hover:bg-red-50 transition-colors"
                                  >
                                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                    </svg>
                                    {t.cancel}
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}

                  {items.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-5 py-16 text-center">
                        <svg className="w-10 h-10 text-gray-200 mx-auto mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                        </svg>
                        <p className="text-sm text-gray-400">{t.noAppointmentsFound}</p>
                        {!showPast && (
                          <Link href={buildHref({ past: '1' })} className="mt-2 inline-block text-sm text-[#E80819] hover:underline underline-offset-2">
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

      {/* Infinite scroll sentinel + spinner */}
      <div ref={sentinelRef} className="h-1" />
      {loadingMore && (
        <div className="mt-4 flex justify-center">
          <svg className="w-5 h-5 text-red-400 animate-spin" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4l3-3-3-3v4a8 8 0 00-8 8h4z" />
          </svg>
        </div>
      )}

      {/* Edit modal */}
      {editModalItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setEditModalItem(null)}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-bold text-gray-900">{t.updateAppointment ?? 'Edit Appointment'}</h2>
              <button onClick={() => setEditModalItem(null)} className="p-1.5 rounded-lg hover:bg-gray-100">
                <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">{t.customerCol}</label>
                <input
                  className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#E80819]"
                  value={editForm.customerName}
                  onChange={(e) => setEditForm((f) => ({ ...f, customerName: e.target.value }))}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">{t.phoneCol ?? 'Phone'}</label>
                <input
                  className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#E80819]"
                  value={editForm.customerPhone}
                  onChange={(e) => setEditForm((f) => ({ ...f, customerPhone: e.target.value }))}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">{t.dateFromPlaceholder ?? 'Date'}</label>
                  <input
                    type="date"
                    className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#E80819]"
                    value={editForm.date}
                    onChange={(e) => setEditForm((f) => ({ ...f, date: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">{t.selectTime ?? 'Time'}</label>
                  <input
                    type="time"
                    className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#E80819]"
                    value={editForm.time}
                    onChange={(e) => setEditForm((f) => ({ ...f, time: e.target.value }))}
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">{t.notes ?? 'Notes'}</label>
                <textarea
                  rows={2}
                  className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#E80819] resize-none"
                  value={editForm.notes}
                  onChange={(e) => setEditForm((f) => ({ ...f, notes: e.target.value }))}
                />
              </div>
            </div>
            {editError && (
              <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-600">
                {editError}
              </p>
            )}
            <div className="flex gap-3 mt-5">
              <button
                onClick={handleEdit}
                disabled={editSaving || !editForm.customerName.trim() || !editForm.date || !editForm.time}
                className="flex-1 py-2.5 rounded-xl bg-[#E80819] text-white text-sm font-semibold hover:bg-[#cc0614] disabled:opacity-50 transition-colors"
              >
                {editSaving ? (t.loadingLabel ?? 'Saving…') : (t.save ?? 'Save')}
              </button>
              <button
                onClick={() => setEditModalItem(null)}
                className="flex-1 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-600 hover:bg-gray-50 transition-colors"
              >
                {t.back ?? 'Back'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel confirmation modal — with SMS notification toggle */}
      {cancelModalId && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => { setCancelModalId(null); setCancelSendSms(true); setCancelSmsMessage(''); }}
        >
          <div
            className="relative w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl ring-1 ring-gray-200 p-5 sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-red-50 flex items-center justify-center flex-shrink-0">
                <svg className="w-5 h-5 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" />
                </svg>
              </div>
              <div>
                <h3 className="text-base font-semibold text-gray-900">
                  {t.cancelAppointmentTitle ?? 'Cancel Appointment'}
                </h3>
                <p className="text-sm text-gray-500 mt-0.5">
                  {t.cancelAppointmentConfirm ?? 'Are you sure you want to cancel this appointment?'}
                </p>
              </div>
            </div>

            {/* SMS toggle */}
            <label className="flex items-center gap-2.5 mb-3 cursor-pointer select-none">
              <button
                type="button"
                role="switch"
                aria-checked={cancelSendSms}
                onClick={() => setCancelSendSms((v) => !v)}
                className={`relative w-9 h-5 rounded-full transition-colors flex-shrink-0 ${cancelSendSms ? 'bg-[#E80819]' : 'bg-gray-200'}`}
              >
                <span className={`absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform ${cancelSendSms ? 'translate-x-4' : ''}`} />
              </button>
              <span className="text-sm text-gray-700">{t.sendSmsNotification ?? 'Send SMS notification to customer'}</span>
            </label>

            {/* Optional message */}
            {cancelSendSms && (
              <div className="mb-4">
                <label className="block text-xs font-medium text-gray-500 mb-1.5">
                  {t.cancelMessageLabel ?? 'Message to customer (optional)'}
                </label>
                <textarea
                  value={cancelSmsMessage}
                  onChange={(e) => setCancelSmsMessage(e.target.value)}
                  placeholder={t.cancelMessagePlaceholder ?? 'Type a message to send to your customer via SMS...'}
                  rows={3}
                  className="w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm text-gray-700 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-[#E80819] focus:border-[#E80819] resize-none"
                />
              </div>
            )}

            <div className="flex gap-2">
              <button
                onClick={() => { setCancelModalId(null); setCancelSendSms(true); setCancelSmsMessage(''); }}
                className="flex-1 py-2.5 rounded-xl border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
              >
                {t.back ?? 'Back'}
              </button>
              <button
                onClick={() => handleCancel(cancelModalId)}
                disabled={cancelSending}
                className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-sm font-semibold text-white transition-colors"
              >
                {cancelSending ? (t.loadingLabel ?? 'Loading…') : (t.yesCancel ?? 'Yes, cancel')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ─────────────────────────────────────────
   Outer page — wraps in Suspense (required
   by Next.js when useSearchParams is used)
───────────────────────────────────────── */
export default function AppointmentsPage() {
  return (
    <Suspense fallback={
      <div className="p-6 sm:p-8">
        <div className="h-8 w-40 bg-gray-100 rounded-xl animate-pulse mb-6" />
        <div className="space-y-2">
          {[...Array(5)].map((_, i) => <div key={i} className="h-14 bg-gray-100 rounded-2xl animate-pulse" />)}
        </div>
      </div>
    }>
      <AppointmentsContent />
    </Suspense>
  );
}
