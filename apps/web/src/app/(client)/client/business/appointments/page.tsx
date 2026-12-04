'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useLanguage } from '@/contexts/LanguageContext';
import Toast, { ToastState } from '@/components/Toast';
import {
  DataTable,
  EmptyState,
  ErrorState,
  StatusPill,
  type DataTableColumn,
  type StatusTone,
} from '@bookit/ui';
import DatePicker from '@/components/DatePicker';

// ─── Types and helpers ────────────────────────────────────────────────────────
// Both generations of this screen carried byte-identical copies of everything
// below. It lives in one module now. → Backlog DISC-30, design handoff §9 F-3
import {
  DAY_KEYS,
  DOW,
  EMPTY_FORM,
  EMPTY_RECURRING,
  MON,
  buildStaffMap,
  formatBookedAt,
  formatDate,
  formatDateMK,
  formatPhone,
  generateRecurringDates,
  generateTimeSlots,
  mapBooking,
  normalizeId,
  sortAppointments,
  todayIso,
  type Appointment,
  type ApptForm,
  type ClosureRecord,
  type Recurring,
  type Service,
  type StaffMember,
  type WorkingHours,
} from '@/lib/appointments';

// ─── Component ────────────────────────────────────────────────────────────────

export default function AppointmentsPage() {
  const { t } = useLanguage();

  const [services, setServices] = useState<Service[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [workingHours, setWorkingHours] = useState<Record<string, WorkingHours>>({});
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [closures, setClosures] = useState<ClosureRecord[]>([]);
  const [loading, setLoading] = useState(true);
  // A failed fetch has to be distinguishable from a day with no bookings.
  // Until now both rendered the empty list. → Backlog IMP-41, handoff §9 F-8
  const [loadError, setLoadError] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [staffFilter, setStaffFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [showPast, setShowPast] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // ── Add/Edit modal ────────────────────────────────────────────────────────
  const [modalOpen, setModalOpen] = useState(false);
  const [editingApptId, setEditingApptId] = useState<string | null>(null);
  const [form, setForm] = useState<ApptForm>(EMPTY_FORM);
  const [recurring, setRecurring] = useState<Recurring>(EMPTY_RECURRING);
  const [timeSlots, setTimeSlots] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  // One modal serves both the row action and the bulk action — the design's
  // M-21 is the same confirm with a count. An empty list means closed.
  const [cancelTargets, setCancelTargets] = useState<string[]>([]);
  const [cancelSendSms, setCancelSendSms] = useState(true);
  const [cancelSmsMessage, setCancelSmsMessage] = useState('');
  const [cancelling, setCancelling] = useState(false);

  // Three-dot menu
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const [toast, setToast] = useState<ToastState | null>(null);

  const TODAY = todayIso();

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

  // ── Load all data ──────────────────────────────────────────────────────────
  const loadAll = useCallback(() => {
    setLoading(true);
    setLoadError(false);
    return Promise.all([
      fetch('/api/client/services').then((r) => r.json()),
      fetch('/api/client/staff').then((r) => r.json()),
      fetch('/api/client/business/hours').then((r) => r.json()),
      fetch('/api/client/appointments?showPast=true').then((r) => r.json()),
      fetch('/api/client/business/closures').then((r) => r.json()),
    ])
      .then(([svcsJson, staffJson, hoursJson, apptJson, closuresJson]) => {
        if (svcsJson.success) setServices(svcsJson.data);

        let staffMap: Record<string, string> = {};
        if (staffJson.success) {
          const mapped: StaffMember[] = (staffJson.data as Array<Record<string, unknown>>).map((s) => ({
            id: s.id as string,
            firstName: s.firstName as string,
            lastName: s.lastName as string,
          }));
          setStaff(mapped);
          staffMap = buildStaffMap(mapped);
        }

        if (hoursJson.success) {
          const map: Record<string, WorkingHours> = {};
          for (const h of hoursJson.data.hours as Array<{ dayOfWeek: string; openTime: string; closeTime: string }>) {
            map[h.dayOfWeek.toLowerCase()] = { isOpen: true, from: h.openTime, to: h.closeTime };
          }
          for (const d of DAY_KEYS) {
            if (!map[d]) map[d] = { isOpen: false, from: '09:00', to: '18:00' };
          }
          setWorkingHours(map);
        }

        if (apptJson.success) {
          setAppointments((apptJson.data as Array<Record<string, unknown>>).map((b) => mapBooking(b, staffMap)));
        }
        if (closuresJson.success) {
          setClosures(
            (closuresJson.data as Array<{ date: string; endDate: string | null }>).map((c) => ({
              date: c.date.split('T')[0],
              endDate: c.endDate ? c.endDate.split('T')[0] : c.date.split('T')[0],
            }))
          );
        }
      })
      .catch(() => setLoadError(true))
      .finally(() => setLoading(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { void loadAll(); }, [loadAll]);

  // ── Auto-refresh when tab becomes visible (new bookings from public flow) ───
  useEffect(() => {
    const staffRef = { current: staff };
    staffRef.current = staff;

    function handleVisibility() {
      if (document.visibilityState !== 'visible') return;
      Promise.all([
        fetch('/api/client/appointments?showPast=true').then((r) => r.json()),
        fetch('/api/client/staff').then((r) => r.json()),
      ])
        .then(([apptJson, staffJson]) => {
          let staffMap: Record<string, string> = buildStaffMap(staffRef.current);
          if (staffJson.success) {
            const mapped: StaffMember[] = (staffJson.data as Array<Record<string, unknown>>).map((s) => ({
              id: s.id as string,
              firstName: s.firstName as string,
              lastName: s.lastName as string,
            }));
            setStaff(mapped);
            staffMap = buildStaffMap(mapped);
          }
          if (apptJson.success) {
            setAppointments((apptJson.data as Array<Record<string, unknown>>).map((b) => mapBooking(b, staffMap)));
          }
        })
        .catch(() => {});
    }

    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Regenerate time slots when add-modal date changes ─────────────────────
  useEffect(() => {
    if (form.date && Object.keys(workingHours).length > 0) {
      const slots = generateTimeSlots(form.date, workingHours);
      setTimeSlots(slots);
      setForm((f) => ({ ...f, time: slots.includes(f.time) ? f.time : '' }));
    } else {
      setTimeSlots([]);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.date, workingHours]);


  function openAdd() { setEditingApptId(null); setForm(EMPTY_FORM); setRecurring(EMPTY_RECURRING); setModalOpen(true); }
  function openEditModal(appt: Appointment) {
    setEditingApptId(appt.id);
    setForm({ customer: appt.customer, customerPhone: appt.customerPhone, serviceId: appt.serviceId, staffId: appt.staffId, date: appt.date, time: appt.time, notes: appt.notes });
    setRecurring(EMPTY_RECURRING);
    setModalOpen(true);
  }
  function closeModal() { setModalOpen(false); setForm(EMPTY_FORM); setEditingApptId(null); }

  async function handleSave() {
    if (!form.customer.trim() || !form.serviceId || !form.date || !form.time) return;
    setSaving(true);
    try {
      const currentMap = buildStaffMap(staff);

      if (editingApptId) {
        // Edit existing appointment
        const res = await fetch(`/api/client/appointments/${editingApptId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            customerName: form.customer,
            customerPhone: form.customerPhone,
            serviceId: form.serviceId,
            ...(form.staffId ? { staffId: form.staffId } : {}),
            date: form.date,
            time: form.time,
            notes: form.notes,
          }),
        });
        const json = await res.json();
        if (!json.success) {
          // Rescheduling into a taken slot is blocked unless the business allows
          // double-booking — keep the modal open so the time can be adjusted.
          if (json.error?.code === 'SLOT_CONFLICT') {
            setToast({ message: t.slotAlreadyBooked, type: 'error' });
            return;
          }
          throw new Error(json.error?.message ?? 'Save failed');
        }
        setAppointments((prev) => prev.map((a) => a.id === editingApptId ? mapBooking(json.data, currentMap) : a));
        setToast({ message: t.appointmentSaved, type: 'success' });
      } else {
        // Create new appointment(s)
        const dates = recurring.enabled && recurring.until
          ? generateRecurringDates(form.date, recurring.frequency, recurring.until)
          : [form.date];

        const groupId = dates.length > 1 ? crypto.randomUUID() : undefined;

        const results = await Promise.all(
          dates.map((date) =>
            fetch('/api/client/appointments', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                customerName: form.customer,
                customerPhone: form.customerPhone,
                serviceId: form.serviceId,
                ...(form.staffId ? { staffId: form.staffId } : {}),
                date,
                time: form.time,
                notes: form.notes,
                ...(groupId ? { recurringGroupId: groupId } : {}),
              }),
            }).then((r) => r.json())
          )
        );

        const succeeded = results.filter((r) => r.success);
        const failed = results.length - succeeded.length;
        succeeded.forEach((r) => setAppointments((prev) => [mapBooking(r.data, currentMap), ...prev]));
        if (failed > 0) {
          // Surface the slot-taken case specifically; double-booking is blocked
          // unless the business has opted in via the availability config.
          const hasConflict = results.some((r) => !r.success && r.error?.code === 'SLOT_CONFLICT');
          setToast({
            message: hasConflict ? t.slotAlreadyBooked : t.recurringFailed,
            type: 'error',
          });
        } else {
          setToast({ message: dates.length > 1 ? t.recurringCreated : t.appointmentSaved, type: 'success' });
        }
      }

      closeModal();
    } catch {
      setToast({ message: t.appointmentSaveFailed, type: 'error' });
    } finally {
      setSaving(false);
    }
  }

  function closeCancel() {
    setCancelTargets([]);
    setCancelSmsMessage('');
    setCancelSendSms(true);
  }

  /**
   * Cancels one appointment or a selection of them. Each is its own request —
   * there is no bulk endpoint — so a partial failure is reported as one rather
   * than swallowed, and the rows that did cancel stay cancelled.
   */
  async function handleCancelAppointments(ids: string[]) {
    setCancelling(true);
    const cancelled: string[] = [];
    let failed = 0;
    try {
      for (const id of ids) {
        try {
          const res = await fetch(`/api/client/appointments/${id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              status: 'cancelled',
              sendSmsNotification: cancelSendSms,
              ...(cancelSendSms && cancelSmsMessage.trim() ? { smsMessage: cancelSmsMessage.trim() } : {}),
            }),
          });
          const json = await res.json();
          if (!json.success) throw new Error();
          cancelled.push(id);
        } catch {
          failed += 1;
        }
      }

      if (cancelled.length > 0) {
        const initiator = cancelSendSms ? 'business' : 'customer';
        setAppointments((prev) =>
          prev.map((a) =>
            cancelled.includes(a.id)
              ? { ...a, status: 'cancelled', cancellationInitiator: initiator }
              : a,
          ),
        );
        setSelectedIds((prev) => prev.filter((id) => !cancelled.includes(id)));
      }

      if (failed === 0) {
        setToast({ message: t.appointmentCancelled, type: 'success' });
      } else if (cancelled.length === 0) {
        setToast({ message: t.appointmentSaveFailed, type: 'error' });
      } else {
        setToast({
          message: `${t.appointmentCancelled} (${cancelled.length}/${ids.length})`,
          type: 'error',
        });
      }
    } finally {
      setCancelling(false);
      closeCancel();
    }
  }

  const future = appointments.filter((a) => !a.isPast);
  const past = appointments.filter((a) => a.isPast);
  const displayed = sortAppointments(showPast ? [...future, ...past] : future);
  const narrowed = displayed.filter(
    (a) => (!staffFilter || a.staffId === staffFilter) && (!statusFilter || a.status === statusFilter),
  );
  const filtered = searchQuery.trim()
    ? narrowed.filter((a) => {
        const q = normalizeId(searchQuery.trim());
        return (
          normalizeId(a.id).includes(q) ||
          (a.bookingToken ? normalizeId(a.bookingToken).includes(q) : false)
        );
      })
    : narrowed;
  const dayIsClosed = form.date ? generateTimeSlots(form.date, workingHours).length === 0 : false;
  const dateIsBlocked = form.date ? closures.some((c) => form.date >= c.date && form.date <= c.endDate) : false;

  const inputCls = 'w-full rounded-lg border border-line/15 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand transition-colors bg-surface';
  const labelCls = 'block text-xs font-medium text-ink-2 mb-1';

  const allShownSelected = filtered.length > 0 && filtered.every((a) => selectedIds.includes(a.id));
  const toggleAll = () =>
    setSelectedIds(allShownSelected ? [] : filtered.map((a) => a.id));
  const toggleOne = (id: string) =>
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const statusTone = (status: string): StatusTone =>
    status === 'cancelled' ? 'neutral'
      : status === 'no_show' ? 'danger'
      : status === 'pending' ? 'warn'
      : 'ok';

  const statusText = (status: string, initiator?: string | null): string =>
    status === 'cancelled'
      ? initiator === 'business'
        ? (t.bookingStatusCancelledWithNotif ?? 'Cancelled with notification')
        : initiator === 'customer'
          ? (t.bookingStatusCancelledWithoutNotif ?? 'Cancelled without notification')
          : (t.bookingStatusCancelled ?? 'Cancelled')
      : status === 'no_show' ? (t.bookingStatusNoShow ?? 'No show')
      : status === 'pending' ? (t.bookingStatusPending ?? 'Pending')
      : status === 'completed' ? (t.bookingStatusDone ?? 'Done')
      : (t.bookingStatusConfirmed ?? 'Confirmed');

  const initials = (name: string) =>
    name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

  const selectCls =
    'rounded-lg border border-line/15 bg-surface px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand';

  /** The row menu, shared by the table and the phone list. */
  function RowMenu({ a }: { a: Appointment }) {
    if (a.isPast || a.status === 'cancelled') return null;
    return (
      <div className="relative inline-block" ref={openMenuId === a.id ? menuRef : undefined}>
        <button
          onClick={(e) => { e.stopPropagation(); setOpenMenuId(openMenuId === a.id ? null : a.id); }}
          aria-label="More actions"
          className="rounded-md px-2 py-1 text-muted transition-colors hover:bg-line/[.06] hover:text-ink"
        >
          ···
        </button>
        {openMenuId === a.id && (
          <div className="absolute right-0 top-full z-20 mt-1 w-40 overflow-hidden rounded-[12px] border border-line/[.12] bg-surface-hi py-1 shadow-xl">
            <button
              onClick={() => { setOpenMenuId(null); openEditModal(a); }}
              className="block w-full px-3 py-2 text-left text-sm text-ink transition-colors hover:bg-line/[.05]"
            >
              {t.updateAppointment ?? 'Edit'}
            </button>
            <button
              onClick={() => { setOpenMenuId(null); setCancelTargets([a.id]); }}
              className="block w-full px-3 py-2 text-left text-sm text-danger transition-colors hover:bg-danger/10"
            >
              {t.cancel}
            </button>
          </div>
        )}
      </div>
    );
  }

  const errorNode = (
    <ErrorState
      title={t.couldNotLoadAppointments ?? 'Could not load appointments'}
      description={t.couldNotLoadDesc ?? 'The list could not be reached. That is not the same as having no bookings.'}
      onRetry={() => { void loadAll(); }}
      retryLabel={t.retry ?? 'Try again'}
    />
  );

  const emptyNode = (
    <EmptyState
      title={searchQuery.trim() ? (t.noResultsForCode ?? 'No results for that code') : (t.noUpcomingAppointments ?? 'No appointments')}
    />
  );

  const columns: DataTableColumn<Appointment>[] = [
    {
      key: 'select',
      header: (
        <input
          type="checkbox"
          checked={allShownSelected}
          onChange={toggleAll}
          aria-label={t.selectAll ?? 'Select all'}
          className="h-4 w-4 accent-[rgb(var(--ns-brand,232_8_25))]"
        />
      ),
      className: 'w-10',
      render: (a) => (
        <input
          type="checkbox"
          checked={selectedIds.includes(a.id)}
          onChange={() => toggleOne(a.id)}
          onClick={(e) => e.stopPropagation()}
          aria-label={`${t.select ?? 'Select'} ${a.customer}`}
          className="h-4 w-4 accent-[rgb(var(--ns-brand,232_8_25))]"
        />
      ),
    },
    {
      key: 'time',
      header: t.timeCol ?? 'Time',
      sortKey: 'time',
      className: 'font-jetbrains tabular-nums whitespace-nowrap',
      headerClassName: 'whitespace-nowrap',
      render: (a) => (
        <span title={formatDate(a.date)}>
          {a.time}
          <span className="ml-2 hidden text-faint lg:inline">{formatDateMK(a.date)}</span>
        </span>
      ),
    },
    {
      key: 'customer',
      header: t.clientCol ?? 'Client',
      sortKey: 'customer',
      className: 'font-semibold',
      render: (a) => (
        <span className="block max-w-[8rem] truncate" title={`${a.customer} · ${formatPhone(a.customerPhone)}`}>
          {a.customer}
        </span>
      ),
    },
    {
      key: 'service',
      header: t.services ?? 'Service',
      render: (a) => (
        <span className="block max-w-[10rem] truncate text-ink-2" title={a.service}>
          {a.service}
          {a.isRecurring && <span className="ml-1.5 text-faint" title={t.recurring ?? 'Recurring'}>⟳</span>}
        </span>
      ),
    },
    {
      key: 'staff',
      header: t.staff ?? 'Staff',
      className: 'w-10',
      headerClassName: 'w-10',
      render: (a) =>
        a.staffName ? (
          <span
            title={a.staffName}
            className="grid h-7 w-7 place-items-center rounded-full bg-raised font-jetbrains text-[10px] font-semibold text-ink-2"
          >
            {initials(a.staffName)}
          </span>
        ) : (
          <span className="text-faint">—</span>
        ),
    },
    {
      key: 'price',
      header: t.priceCol ?? 'Price',
      align: 'right',
      className: 'font-jetbrains tabular-nums',
      render: (a) => (a.servicePrice != null ? a.servicePrice.toLocaleString('mk-MK') : <span className="text-faint">—</span>),
    },
    {
      key: 'deposit',
      header: t.depositCol ?? 'Deposit',
      render: (a) =>
        (a.depositAmount ?? 0) > 0 ? (
          <StatusPill tone="ok">{t.depositPaid ?? 'Deposit paid'}</StatusPill>
        ) : (
          <StatusPill tone="neutral">{t.noDeposit ?? 'No deposit'}</StatusPill>
        ),
    },
    {
      key: 'status',
      header: t.statusCol ?? 'Status',
      render: (a) => (
        <StatusPill tone={statusTone(a.status)}>
          {statusText(a.status, a.cancellationInitiator)}
        </StatusPill>
      ),
    },
    {
      key: 'code',
      header: t.codeCol ?? 'Code',
      className: 'hidden font-jetbrains text-xs uppercase text-muted 2xl:table-cell',
      headerClassName: 'hidden 2xl:table-cell',
      render: (a) => (a.bookingToken ? a.bookingToken.slice(0, 8) : <span className="text-faint">—</span>),
    },
    {
      key: 'menu',
      header: <span className="sr-only">More actions</span>,
      align: 'right',
      className: 'w-10',
      render: (a) => <RowMenu a={a} />,
    },
  ];

  return (
    <div className="p-4 sm:p-8">
      {/* ── Page header ───────────────────────────────────────────────────── */}
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-ink">{t.listOfAppointments ?? 'List of appointments'}</h1>
          <p className="mt-0.5 text-sm text-muted">
            {loading || loadError ? ' ' : `${filtered.length} ${filtered.length === 1 ? (t.resultLabel ?? 'result') : (t.resultsLabel ?? 'results')}`}
          </p>
        </div>
        <button
          onClick={openAdd}
          className="ns-btn-primary flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white"
        >
          <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          {t.addAppointment ?? 'New appointment'}
        </button>
      </div>

      <div className="overflow-hidden rounded-2xl border border-line/10 bg-surface">
        {/* ── Bulk action bar ─────────────────────────────────────────────── */}
        {selectedIds.length > 0 && (
          <div className="flex flex-wrap items-center gap-3 border-b border-line/10 bg-brand/[.06] px-4 py-3">
            <span className="text-sm font-semibold text-ink">
              {selectedIds.length} {t.selectedCount ?? 'selected'}
            </span>
            <div className="ml-auto flex items-center gap-2">
              <button
                onClick={() => setCancelTargets(selectedIds)}
                className="rounded-lg border border-danger/30 px-3 py-1.5 text-sm font-medium text-danger transition-colors hover:bg-danger/10"
              >
                {t.cancelAppointments ?? 'Cancel appointments'}
              </button>
              <button
                onClick={() => setSelectedIds([])}
                className="rounded-lg px-3 py-1.5 text-sm font-medium text-muted transition-colors hover:text-ink"
              >
                {t.clearSelection ?? 'Clear selection'}
              </button>
            </div>
          </div>
        )}

        {/* ── Filters ─────────────────────────────────────────────────────── */}
        <div className="flex flex-wrap items-center gap-2 border-b border-line/10 px-4 py-3">
          <select
            value={staffFilter}
            onChange={(e) => setStaffFilter(e.target.value)}
            aria-label={t.staff ?? 'Staff'}
            className={selectCls}
          >
            <option value="">{t.allStaff ?? 'All staff'}</option>
            {staff.map((s) => (
              <option key={s.id} value={s.id}>{s.firstName} {s.lastName}</option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label={t.statusCol ?? 'Status'}
            className={selectCls}
          >
            <option value="">{t.allStatuses ?? 'All statuses'}</option>
            {['confirmed', 'pending', 'completed', 'cancelled', 'no_show'].map((s) => (
              <option key={s} value={s}>{statusText(s)}</option>
            ))}
          </select>

          <div className="relative min-w-[160px] flex-1 sm:max-w-xs">
            <svg className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.searchByCode}
              className="w-full rounded-lg border border-line/15 bg-surface py-2 pl-9 pr-3 text-sm text-ink placeholder:text-faint focus:outline-none focus:ring-2 focus:ring-brand"
            />
          </div>

          <label className="ml-auto flex cursor-pointer select-none items-center gap-2.5">
            <button
              type="button"
              role="switch"
              aria-checked={showPast}
              aria-label={t.showPastAppointments}
              onClick={() => setShowPast((s) => !s)}
              className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${showPast ? 'bg-brand' : 'bg-line/20'}`}
            >
              <span className={`absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-surface shadow transition-transform ${showPast ? 'translate-x-4' : ''}`} />
            </button>
            <span className="text-sm text-ink-2">{t.showPastAppointments}</span>
          </label>
        </div>

        {/* One state for both layouts; the table and the phone list share them. */}
        {loading || loadError || filtered.length === 0 ? (
          <DataTable
            columns={columns}
            rows={filtered}
            rowKey={(a) => a.id}
            isLoading={loading}
            isError={loadError}
            caption={t.listOfAppointments ?? 'List of appointments'}
            error={errorNode}
            empty={emptyNode}
          />
        ) : (
          <>
            {/* ── Phone: a card per appointment ───────────────────────────── */}
            <ul className="divide-y divide-line/[.06] sm:hidden">
              {filtered.map((a) => (
                <li key={a.id} className={`px-4 py-3 ${a.status === 'cancelled' || a.isPast ? 'opacity-40' : ''}`}>
                  <div className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(a.id)}
                      onChange={() => toggleOne(a.id)}
                      aria-label={`${t.select ?? 'Select'} ${a.customer}`}
                      className="mt-1 h-4 w-4 accent-[rgb(var(--ns-brand,232_8_25))]"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline gap-2">
                        <span className="font-jetbrains text-sm tabular-nums text-ink">{a.time}</span>
                        <span className="truncate text-sm font-semibold text-ink">{a.customer}</span>
                      </div>
                      <p className="mt-0.5 truncate text-sm text-muted">
                        {a.service}
                        {a.staffName && <span className="text-faint"> · {a.staffName}</span>}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <StatusPill tone={statusTone(a.status)}>
                          {statusText(a.status, a.cancellationInitiator)}
                        </StatusPill>
                        {(a.depositAmount ?? 0) > 0 && (
                          <StatusPill tone="ok">{t.depositPaid ?? 'Deposit paid'}</StatusPill>
                        )}
                        {a.servicePrice != null && (
                          <span className="font-jetbrains text-xs tabular-nums text-muted">
                            {a.servicePrice.toLocaleString('mk-MK')}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="shrink-0">
                      <RowMenu a={a} />
                    </div>
                  </div>
                </li>
              ))}
            </ul>

            {/* ── Tablet and up: the full table ───────────────────────────── */}
            <div className="hidden sm:block">
              <DataTable
                columns={columns}
                rows={filtered}
                rowKey={(a) => a.id}
                caption={t.listOfAppointments ?? 'List of appointments'}
                rowClassName={(a) => (a.status === 'cancelled' || a.isPast ? 'opacity-40' : '')}
                error={errorNode}
                empty={emptyNode}
              />
            </div>
          </>
        )}
      </div>

      {/* ─── Add / Edit Modal ─── */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4 overflow-y-auto" onClick={closeModal}>
          <div className="bg-surface rounded-t-2xl sm:rounded-2xl shadow-2xl w-full max-w-md p-5 sm:p-6 max-h-[92vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-bold text-ink">{editingApptId ? (t.updateAppointment ?? 'Edit Appointment') : t.addAppointment}</h2>
              <button onClick={closeModal} className="p-1.5 rounded-lg hover:bg-line/[.06] transition-colors">
                <svg className="w-5 h-5 text-faint" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="space-y-4">
              {/* Customer */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className={labelCls.replace(' mb-1', '')}>{t.customer}</label>
                  <span className="text-xs text-faint">{form.customer.length}/30</span>
                </div>
                <input
                  className={inputCls}
                  placeholder="Никола Стојановски"
                  value={form.customer}
                  maxLength={30}
                  onChange={(e) => { if (e.target.value.length <= 30) setForm((f) => ({ ...f, customer: e.target.value })); }}
                  autoFocus
                />
              </div>
              {/* Phone */}
              <div>
                <label className={labelCls}>{t.phone}</label>
                <input
                  type="tel"
                  inputMode="numeric"
                  className={inputCls}
                  placeholder="07XXXXXXX"
                  value={form.customerPhone}
                  onChange={(e) => {
                    const val = e.target.value.replace(/\D/g, '').slice(0, 9);
                    setForm((f) => ({ ...f, customerPhone: val }));
                  }}
                />
                {form.customerPhone && !/^07\d{7}$/.test(form.customerPhone) && (
                  <p className="mt-1 text-xs text-faint">{t.phoneFormatHint}</p>
                )}
              </div>
              {/* Service */}
              <div>
                <label className={labelCls}>{t.services}</label>
                <select className={inputCls} value={form.serviceId} onChange={(e) => setForm((f) => ({ ...f, serviceId: e.target.value }))}>
                  <option value="">{t.chooseService}</option>
                  {services.map((s) => (
                    <option key={s.id} value={s.id}>{s.name} · {s.durationMinutes} min</option>
                  ))}
                </select>
              </div>
              {/* Staff */}
              {staff.length > 0 && (
                <div>
                  <label className={labelCls}>{t.staff}</label>
                  <select className={inputCls} value={form.staffId} onChange={(e) => setForm((f) => ({ ...f, staffId: e.target.value }))}>
                    <option value="">{t.allEmployees}</option>
                    {staff.map((s) => (
                      <option key={s.id} value={s.id}>{s.firstName} {s.lastName}</option>
                    ))}
                  </select>
                </div>
              )}
              {/* Date */}
              <div>
                <label className={labelCls}>{t.appointmentOn}</label>
                <DatePicker value={form.date} onChange={(v) => setForm((f) => ({ ...f, date: v }))} placeholder={t.selectDate ?? 'Select date'} minDate={editingApptId ? undefined : TODAY} />
                {form.date && dayIsClosed && (
                  <p className="mt-1 text-xs text-danger flex items-center gap-1">
                    <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    {t.closedOnDay}
                  </p>
                )}
                {form.date && !dayIsClosed && dateIsBlocked && (
                  <p className="mt-1 text-xs text-warn flex items-center gap-1">
                    <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    {t.dateBlockedByVacation ?? 'This date is marked as unavailable (vacation/closure).'}
                  </p>
                )}
              </div>
              {/* Time */}
              <div>
                <label className={labelCls}>{t.selectTime}</label>
                <select
                  className={`${inputCls} ${!form.date || dayIsClosed ? 'text-faint' : ''}`}
                  value={form.time}
                  onChange={(e) => setForm((f) => ({ ...f, time: e.target.value }))}
                  disabled={!form.date || dayIsClosed}
                >
                  <option value="">{!form.date ? `— ${t.selectDate} —` : dayIsClosed ? t.closedOnDay : `— ${t.selectTime} —`}</option>
                  {timeSlots.map((slot) => <option key={slot} value={slot}>{slot}</option>)}
                </select>
              </div>
              {/* Notes */}
              <div>
                <label className={labelCls}>{t.notes}</label>
                <textarea className={`${inputCls} resize-none`} rows={2} placeholder="..." value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} />
              </div>

              {/* Recurring — only for new appointments */}
              {!editingApptId && <div>
                  <div className="flex items-center justify-between">
                    <label className={labelCls}>{t.recurring}</label>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={recurring.enabled}
                      onClick={() => setRecurring((r) => ({ ...r, enabled: !r.enabled }))}
                      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full transition-colors duration-150 ${recurring.enabled ? 'bg-brand' : 'bg-line/10'}`}
                    >
                      <span className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-surface shadow-sm transition-transform duration-150 ${recurring.enabled ? 'translate-x-4' : 'translate-x-0'}`} />
                    </button>
                  </div>
                  {recurring.enabled && (
                    <div className="mt-3 grid grid-cols-2 gap-3">
                      <div>
                        <label className={labelCls}>{t.recurringFreq}</label>
                        <select
                          className={inputCls}
                          value={recurring.frequency}
                          onChange={(e) => setRecurring((r) => ({ ...r, frequency: e.target.value as Recurring['frequency'] }))}
                        >
                          <option value="weekly">{t.recurringWeekly}</option>
                          <option value="biweekly">{t.recurringBiweekly}</option>
                          <option value="monthly">{t.recurringMonthly}</option>
                        </select>
                      </div>
                      <div>
                        <label className={labelCls}>{t.recurringUntil}</label>
                        <DatePicker
                          value={recurring.until}
                          onChange={(v) => setRecurring((r) => ({ ...r, until: v }))}
                          placeholder={t.selectDate ?? 'Select date'}
                          minDate={form.date || TODAY}
                          dropUp
                        />
                      </div>
                    </div>
                  )}
                </div>}
            </div>

            <div className="flex gap-2 mt-5">
              <button
                onClick={handleSave}
                disabled={saving || !form.customer.trim() || !form.serviceId || !form.date || !form.time}
                className="flex-1 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {saving ? '...' : t.save}
              </button>
              <button onClick={closeModal} className="flex-1 rounded-lg border border-line/15 px-4 py-2 text-sm font-medium text-ink-2 hover:bg-line/[.04] transition-colors">
                {t.cancel}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── Cancel confirmation modal (with SMS option) ─── */}
      {cancelTargets.length > 0 && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <button
            aria-label="Close"
            onClick={closeCancel}
            className="absolute inset-0 bg-black/40 backdrop-blur-sm"
          />
          <div className="relative w-full sm:max-w-md bg-surface rounded-t-2xl sm:rounded-2xl shadow-2xl ring-1 ring-line/15 p-5 sm:p-6">
            <div className="flex items-start gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-danger/10 flex items-center justify-center flex-shrink-0">
                <svg className="w-5 h-5 text-danger" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" />
                </svg>
              </div>
              <div>
                <h3 className="text-base font-semibold text-ink">
                  {t.cancelAppointment ?? 'Cancel appointment'}?
                </h3>
                <p className="text-sm text-muted mt-0.5">
                  {t.confirmRemoveDesc ?? 'This action cannot be undone.'}
                </p>
              </div>
            </div>

            {/* SMS notification toggle */}
            <label className="flex items-center gap-2.5 mb-3 cursor-pointer select-none">
              <button
                type="button"
                role="switch"
                aria-checked={cancelSendSms}
                aria-label={t.sendSmsNotification ?? 'Send SMS notification to customer'}
                onClick={() => setCancelSendSms((v) => !v)}
                className={`relative w-9 h-5 rounded-full transition-colors flex-shrink-0 ${cancelSendSms ? 'bg-brand' : 'bg-line/10'}`}
              >
                <span className={`absolute top-0.5 left-0.5 w-4 h-4 bg-surface rounded-full shadow transition-transform ${cancelSendSms ? 'translate-x-4' : ''}`} />
              </button>
              <span className="text-sm text-ink-2">{t.sendSmsNotification ?? 'Send SMS notification to customer'}</span>
            </label>

            {/* Optional message textarea */}
            {cancelSendSms && (
              <div className="mb-4">
                <label className="block text-xs font-medium text-muted mb-1.5">
                  {t.cancelMessageLabel ?? 'Message to customer (optional)'}
                </label>
                <textarea
                  value={cancelSmsMessage}
                  onChange={(e) => setCancelSmsMessage(e.target.value)}
                  placeholder={t.cancelMessagePlaceholder ?? 'Type a message to send to your customer via SMS...'}
                  rows={3}
                  className="w-full rounded-xl border border-line/15 px-3 py-2.5 text-sm text-ink-2 placeholder:text-faint focus:outline-none focus:ring-2 focus:ring-brand focus:border-brand resize-none"
                />
              </div>
            )}

            <div className="flex gap-2">
              <button
                onClick={closeCancel}
                className="flex-1 py-2.5 rounded-xl border border-line/15 text-sm font-medium text-ink-2 hover:bg-line/[.04] active:bg-line/[.06] transition-colors"
              >
                {t.cancel ?? 'Cancel'}
              </button>
              <button
                onClick={() => handleCancelAppointments(cancelTargets)}
                disabled={cancelling}
                className="flex-1 py-2.5 rounded-xl bg-danger hover:bg-danger/90 disabled:opacity-60 text-sm font-semibold text-white transition-colors active:scale-[0.98]"
              >
                {cancelling ? (t.loadingLabel ?? 'Processing...') : (t.yesCancel ?? 'Yes, cancel')}
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && <Toast {...toast} onClose={() => setToast(null)} />}
    </div>
  );
}
