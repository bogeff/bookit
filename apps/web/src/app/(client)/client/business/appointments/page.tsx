'use client';

import { useEffect, useRef, useState } from 'react';
import { useLanguage } from '@/contexts/LanguageContext';
import Toast, { ToastState } from '@/components/Toast';
import DatePicker from '@/components/DatePicker';

// ─── Types ────────────────────────────────────────────────────────────────────

interface Service {
  id: string;
  name: string;
  durationMinutes: number;
}

interface StaffMember {
  id: string;
  firstName: string;
  lastName: string;
}

interface WorkingHours {
  isOpen: boolean;
  from: string;
  to: string;
}

interface Appointment {
  id: string;
  customer: string;
  customerPhone: string;
  date: string;
  time: string;
  service: string;
  serviceId: string;
  servicePrice: number | null;
  depositAmount: number | null;
  staffId: string;
  staffName: string;
  notes: string;
  isPast: boolean;
  createdAt: string;
  status: string;
  bookingToken: string | null;
  isRecurring: boolean;
  cancellationInitiator: string | null;
}

interface ApptForm {
  customer: string;
  customerPhone: string;
  serviceId: string;
  staffId: string;
  date: string;
  time: string;
  notes: string;
}

interface Recurring {
  enabled: boolean;
  frequency: 'weekly' | 'biweekly' | 'monthly';
  until: string;
}

interface ClosureRecord {
  date: string;   // YYYY-MM-DD start
  endDate: string; // YYYY-MM-DD end (inclusive)
}

const EMPTY_FORM: ApptForm = { customer: '', customerPhone: '', serviceId: '', staffId: '', date: '', time: '', notes: '' };
const EMPTY_RECURRING: Recurring = { enabled: false, frequency: 'weekly', until: '' };

function generateRecurringDates(startDate: string, frequency: Recurring['frequency'], until: string): string[] {
  if (!startDate || !until) return [startDate];
  const dates: string[] = [];
  const end = new Date(until + 'T00:00:00');
  const cur = new Date(startDate + 'T00:00:00');
  while (cur <= end) {
    dates.push(cur.toISOString().split('T')[0]);
    if (frequency === 'weekly') cur.setDate(cur.getDate() + 7);
    else if (frequency === 'biweekly') cur.setDate(cur.getDate() + 14);
    else cur.setMonth(cur.getMonth() + 1);
  }
  return dates;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const DOW = ['Нед', 'Пон', 'Вт', 'Сре', 'Чет', 'Пет', 'Саб'];
const MON = ['Јан', 'Фев', 'Мар', 'Апр', 'Мај', 'Јун', 'Јул', 'Авг', 'Сеп', 'Окт', 'Ное', 'Дек'];
const DAY_KEYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

function formatDate(dateStr: string) {
  const d = new Date(dateStr + 'T00:00:00');
  return `${DOW[d.getDay()]}, ${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}`;
}

function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function generateTimeSlots(dateStr: string, wh: Record<string, WorkingHours>): string[] {
  if (!dateStr) return [];
  const d = new Date(dateStr + 'T00:00:00');
  const dayKey = DAY_KEYS[d.getDay()];
  const h = wh[dayKey];
  if (!h || !h.isOpen) return [];
  const [fH, fM] = h.from.split(':').map(Number);
  const [tH, tM] = h.to.split(':').map(Number);
  const start = fH * 60 + fM;
  const end = tH * 60 + tM;
  const slots: string[] = [];
  for (let m = start; m < end; m += 30) {
    slots.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
  }
  return slots;
}

const MK_FMT = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Europe/Skopje',
});
const MK_DATE_FMT = new Intl.DateTimeFormat('en-CA', {
  year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Europe/Skopje',
});
const MK_DATETIME_FMT = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit', month: '2-digit', year: 'numeric',
  hour: '2-digit', minute: '2-digit', hour12: false,
  timeZone: 'Europe/Skopje',
});

function buildStaffMap(staffList: StaffMember[]): Record<string, string> {
  const map: Record<string, string> = {};
  for (const s of staffList) map[s.id] = `${s.firstName} ${s.lastName}`;
  return map;
}

function formatPhone(phone: string): string {
  const match = phone?.match(/^(\+389)(\d{2})(\d{3})(\d{3})$/);
  if (match) return `${match[1]} ${match[2]} ${match[3]} ${match[4]}`;
  return phone ?? '';
}

function mapBooking(b: Record<string, unknown>, staffMap: Record<string, string> = {}): Appointment {
  const start = new Date(b.startTime as string);
  const dateStr = MK_DATE_FMT.format(start);
  const timeStr = MK_FMT.format(start);
  const snap = b.serviceSnapshot as { name?: string; price?: unknown } | undefined;
  const svc = b.service as { id?: string; name?: string } | undefined;
  const staffId = (b.staffId as string) ?? '';
  const payment = b.payment as { amount?: unknown; status?: string } | null | undefined;
  const depositAmount = payment?.status === 'completed' && payment?.amount != null
    ? (typeof (payment.amount as { toNumber?: () => number }).toNumber === 'function'
        ? (payment.amount as { toNumber: () => number }).toNumber()
        : Number(payment.amount))
    : null;
  const servicePriceRaw = snap?.price;
  const servicePrice = servicePriceRaw != null ? Number(servicePriceRaw) : null;
  return {
    id: b.id as string,
    customer: b.customerName as string,
    customerPhone: b.customerPhone as string,
    date: dateStr,
    time: timeStr,
    service: svc?.name ?? snap?.name ?? '',
    serviceId: b.serviceId as string,
    servicePrice: servicePrice != null && Number.isFinite(servicePrice) ? servicePrice : null,
    depositAmount: depositAmount != null && Number.isFinite(depositAmount) ? depositAmount : null,
    staffId,
    staffName: staffMap[staffId] ?? '',
    notes: (b.notes as string) ?? '',
    isPast: start < new Date(),
    createdAt: (b.createdAt as string) ?? '',
    status: (b.status as string) ?? 'confirmed',
    bookingToken: (b.bookingToken as string | null) ?? null,
    isRecurring: (b.recurringGroupId as string | null) != null,
    cancellationInitiator: (b.cancellationInitiator as string | null) ?? null,
  };
}

function sortAppointments(arr: Appointment[]): Appointment[] {
  return [...arr].sort((a, b) => {
    const tA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const tB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    if (tB !== tA) return tB - tA;
    return a.date.localeCompare(b.date);
  });
}

function normalizeId(s: string) { return s.replace(/-/g, '').toLowerCase(); }

// ─── Component ────────────────────────────────────────────────────────────────

export default function AppointmentsPage() {
  const { t } = useLanguage();

  const [services, setServices] = useState<Service[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [workingHours, setWorkingHours] = useState<Record<string, WorkingHours>>({});
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [closures, setClosures] = useState<ClosureRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [showPast, setShowPast] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // ── Add/Edit modal ────────────────────────────────────────────────────────
  const [modalOpen, setModalOpen] = useState(false);
  const [editingApptId, setEditingApptId] = useState<string | null>(null);
  const [form, setForm] = useState<ApptForm>(EMPTY_FORM);
  const [recurring, setRecurring] = useState<Recurring>(EMPTY_RECURRING);
  const [timeSlots, setTimeSlots] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  // ── Inline row editing ────────────────────────────────────────────────────
  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [editRowForm, setEditRowForm] = useState<ApptForm>(EMPTY_FORM);
  const [rowTimeSlots, setRowTimeSlots] = useState<string[]>([]);
  const [rowSaving, setRowSaving] = useState(false);

  const [cancelModalId, setCancelModalId] = useState<string | null>(null);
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

  // ── Load all data on mount ─────────────────────────────────────────────────
  useEffect(() => {
    Promise.all([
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
      .catch(() => setToast({ message: t.saveFailed, type: 'error' }))
      .finally(() => setLoading(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

  // ── Regenerate time slots for inline row editing ───────────────────────────
  useEffect(() => {
    if (!editingRowId || !editRowForm.date || Object.keys(workingHours).length === 0) {
      setRowTimeSlots([]);
      return;
    }
    const slots = generateTimeSlots(editRowForm.date, workingHours);
    setRowTimeSlots(slots);
    setEditRowForm((f) => ({ ...f, time: slots.includes(f.time) ? f.time : (slots[0] ?? '') }));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingRowId, editRowForm.date, workingHours]);


  function openAdd() { setEditingApptId(null); setForm(EMPTY_FORM); setRecurring(EMPTY_RECURRING); setModalOpen(true); }
  function openEditModal(appt: Appointment) {
    setEditingApptId(appt.id);
    setForm({ customer: appt.customer, customerPhone: appt.customerPhone, serviceId: appt.serviceId, staffId: appt.staffId, date: appt.date, time: appt.time, notes: appt.notes });
    setRecurring(EMPTY_RECURRING);
    setModalOpen(true);
  }
  function closeModal() { setModalOpen(false); setForm(EMPTY_FORM); setEditingApptId(null); }

  function startRowEdit(appt: Appointment) {
    setEditingRowId(appt.id);
    setEditRowForm({ customer: appt.customer, customerPhone: appt.customerPhone, serviceId: appt.serviceId, staffId: appt.staffId, date: appt.date, time: appt.time, notes: appt.notes });
  }

  function cancelRowEdit() { setEditingRowId(null); setEditRowForm(EMPTY_FORM); }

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

  async function saveRowEdit() {
    if (!editingRowId || !editRowForm.customer.trim() || !editRowForm.serviceId || !editRowForm.date || !editRowForm.time) return;
    setRowSaving(true);
    try {
      const res = await fetch(`/api/client/appointments/${editingRowId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: editRowForm.customer,
          customerPhone: editRowForm.customerPhone,
          serviceId: editRowForm.serviceId,
          ...(editRowForm.staffId ? { staffId: editRowForm.staffId } : {}),
          date: editRowForm.date,
          time: editRowForm.time,
          notes: editRowForm.notes,
        }),
      });
      const json = await res.json();
      if (!json.success) {
        // Same no-overlap rule on inline row reschedule — keep the row in edit
        // mode so the time can be changed.
        if (json.error?.code === 'SLOT_CONFLICT') {
          setToast({ message: t.slotAlreadyBooked, type: 'error' });
          return;
        }
        throw new Error(json.error?.message ?? 'Save failed');
      }
      const currentMap = buildStaffMap(staff);
      setAppointments((prev) => prev.map((a) => a.id === editingRowId ? mapBooking(json.data, currentMap) : a));
      setToast({ message: t.appointmentSaved, type: 'success' });
      cancelRowEdit();
    } catch {
      setToast({ message: t.appointmentSaveFailed, type: 'error' });
    } finally {
      setRowSaving(false);
    }
  }

  async function handleCancelAppointment(id: string) {
    setCancelling(true);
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
      const initiator = cancelSendSms ? 'business' : 'customer';
      setAppointments((prev) => prev.map((a) => a.id === id ? { ...a, status: 'cancelled', cancellationInitiator: initiator } : a));
      setToast({ message: t.appointmentCancelled, type: 'success' });
    } catch {
      setToast({ message: t.appointmentSaveFailed, type: 'error' });
    } finally {
      setCancelling(false);
      setCancelModalId(null);
      setCancelSmsMessage('');
      setCancelSendSms(true);
    }
  }

  const future = appointments.filter((a) => !a.isPast);
  const past = appointments.filter((a) => a.isPast);
  const displayed = sortAppointments(showPast ? [...future, ...past] : future);
  const filtered = searchQuery.trim()
    ? displayed.filter((a) => {
        const q = normalizeId(searchQuery.trim());
        return (
          normalizeId(a.id).includes(q) ||
          (a.bookingToken ? normalizeId(a.bookingToken).includes(q) : false)
        );
      })
    : displayed;
  const dayIsClosed = form.date ? generateTimeSlots(form.date, workingHours).length === 0 : false;
  const dateIsBlocked = form.date ? closures.some((c) => form.date >= c.date && form.date <= c.endDate) : false;

  const inputCls = 'w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#E80819] transition-colors bg-white';
  const labelCls = 'block text-xs font-medium text-gray-700 mb-1';

  return (
    <div className="p-4 sm:p-8">
      {/* Result counter */}
      <p className="text-sm text-gray-500 mb-3 min-h-[1.25rem]">
        {!loading && `${t.allAppointmentsDesc ?? 'All appointments.'} ${filtered.length} ${filtered.length !== 1 ? (t.resultsLabel ?? 'results') : (t.resultLabel ?? 'result')}.`}
      </p>

      {/* Controls row — search, filters, and New Appointment button all on one line */}
      <div className="flex flex-wrap items-center gap-2 sm:gap-3 mb-4">
        {/* Search bar */}
        <div className="relative flex-1 min-w-[160px] sm:max-w-xs">
          <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.searchByCode}
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#E80819] bg-white"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          )}
        </div>

        {/* Past toggle */}
        <button
          onClick={() => setShowPast((s) => !s)}
          className={`flex items-center gap-2 text-sm font-medium px-3 py-2 rounded-lg border transition-colors ${showPast ? 'border-red-200 bg-red-50 text-[#E80819]' : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'}`}
        >
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2a1 1 0 01-.293.707L13 13.414V19a1 1 0 01-.553.894l-4 2A1 1 0 017 21v-7.586L3.293 6.707A1 1 0 013 6V4z" />
          </svg>
          {showPast ? t.hidePastAppointments : t.showPastAppointments}
        </button>

        {/* New Appointment button — pushed to right */}
        <button
          onClick={openAdd}
          className="ml-auto flex items-center gap-2 rounded-lg bg-[#E80819] px-3 sm:px-4 py-2 text-sm font-semibold text-white hover:bg-[#cc0614] active:bg-[#cc0614] transition-colors shrink-0"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          <span className="hidden sm:inline">{t.addAppointment}</span>
          <span className="sm:hidden">+</span>
        </button>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-200">
        {loading ? (
          <div className="flex justify-center py-16">
            <svg className="w-6 h-6 animate-spin text-[#E80819]" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
            </svg>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <div className="w-14 h-14 rounded-full bg-gray-100 flex items-center justify-center mb-4">
              <svg className="w-7 h-7 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
            </div>
            <p className="text-sm text-gray-500">{searchQuery ? 'No results for that code.' : t.noUpcomingAppointments}</p>
          </div>
        ) : (
          <>
          {/* ── Mobile card list ───────────────────────────────────────────── */}
          <ul className="divide-y divide-gray-100 sm:hidden">
            {filtered.map((appt) => {
              const isCancelled = appt.status === 'cancelled';
              const statusLabel = isCancelled
                ? appt.cancellationInitiator === 'business'
                  ? t.bookingStatusCancelledWithNotif ?? 'Cancelled with notification'
                  : appt.cancellationInitiator === 'customer'
                    ? t.bookingStatusCancelledWithoutNotif ?? 'Cancelled without notification'
                    : t.bookingStatusCancelled ?? 'Cancelled'
                : t.bookingStatusConfirmed ?? 'Confirmed';
              return (
                <li
                  key={appt.id}
                  className={`relative px-4 py-3.5 ${appt.isPast || isCancelled ? 'opacity-60' : ''}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-semibold text-gray-900 truncate">{appt.customer}</p>
                        <span className="text-xs font-semibold text-[#E80819] tabular-nums">{appt.time}</span>
                      </div>
                      <p className="text-xs text-gray-500 mt-0.5">{formatDate(appt.date)}</p>
                      <p className="text-sm text-gray-700 mt-1.5 truncate">{appt.service}</p>
                      {appt.staffName && (
                        <p className="text-xs text-gray-400 mt-0.5 truncate">{t.withStaff ?? 'with'} {appt.staffName}</p>
                      )}
                      {appt.depositAmount != null && appt.depositAmount > 0 && (
                        <p className="text-xs text-gray-400 mt-0.5">💰 {appt.depositAmount} МКД</p>
                      )}
                      {appt.customerPhone && (
                        <a
                          href={`tel:${appt.customerPhone}`}
                          className="inline-flex items-center gap-1 text-xs text-emerald-600 mt-1.5 font-medium"
                        >
                          <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.25 6.75c0 8.284 6.716 15 15 15h2.25a2.25 2.25 0 002.25-2.25v-1.372c0-.516-.351-.966-.852-1.091l-4.423-1.106c-.44-.11-.902.055-1.173.417l-.97 1.293c-.282.376-.769.542-1.21.38a12.035 12.035 0 01-7.143-7.143c-.162-.441.004-.928.38-1.21l1.293-.97c.363-.271.527-.734.417-1.173L6.963 3.102a1.125 1.125 0 00-1.091-.852H4.5A2.25 2.25 0 002.25 4.5v2.25z" />
                          </svg>
                          {formatPhone(appt.customerPhone)}
                        </a>
                      )}
                      {appt.notes && (
                        <p className="text-xs text-gray-500 mt-1.5 line-clamp-2">{appt.notes}</p>
                      )}
                      <span className={`mt-2 inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${isCancelled ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-700'}`}>
                        {statusLabel}
                      </span>
                    </div>
                    {!appt.isPast && !isCancelled && (
                      <div className="relative shrink-0 mt-0.5" ref={openMenuId === appt.id ? menuRef : undefined}>
                        <button
                          onClick={() => setOpenMenuId((v) => v === appt.id ? null : appt.id)}
                          aria-label="More actions"
                          className="flex items-center justify-center w-9 h-9 rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50 transition-colors"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 5v.01M12 12v.01M12 19v.01" />
                          </svg>
                        </button>
                        {openMenuId === appt.id && (
                          <div className="absolute right-0 top-full mt-1 z-20 w-40 bg-white rounded-xl border border-gray-200 shadow-lg py-1 text-sm">
                            <button
                              onClick={() => { setOpenMenuId(null); openEditModal(appt); }}
                              className="w-full flex items-center gap-2 px-3 py-2 text-gray-700 hover:bg-gray-50 transition-colors"
                            >
                              <svg className="w-3.5 h-3.5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                              </svg>
                              {t.updateAppointment ?? 'Edit'}
                            </button>
                            <button
                              onClick={() => { setOpenMenuId(null); setCancelModalId(appt.id); }}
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
                  </div>
                </li>
              );
            })}
          </ul>

          {/* ── Desktop table ───────────────────────────────────────────────── */}
          <div className={`hidden sm:block rounded-b-xl ${openMenuId ? 'overflow-visible' : 'overflow-x-auto'}`}>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50/50">
                  <th className="text-left text-xs font-semibold text-gray-500 uppercase tracking-wide px-5 py-3">{t.customer}</th>
                  <th className="text-left text-xs font-semibold text-gray-500 uppercase tracking-wide px-5 py-3">{t.appointmentOn}</th>
                  <th className="text-left text-xs font-semibold text-gray-500 uppercase tracking-wide px-5 py-3">{t.serviceCol ?? t.services}</th>
                  <th className="text-left text-xs font-semibold text-gray-500 uppercase tracking-wide px-5 py-3">{t.priceCol ?? 'Price'}</th>
                  <th className="text-left text-xs font-semibold text-gray-500 uppercase tracking-wide px-5 py-3">{t.confirmedOn}</th>
                  <th className="text-left text-xs font-semibold text-gray-500 uppercase tracking-wide px-5 py-3">{t.statusCol ?? 'Status'}</th>
                  <th className="w-24" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {filtered.map((appt) => {
                  const isEditingRow = editingRowId === appt.id;
                  const rowDayIsClosed = isEditingRow && editRowForm.date ? generateTimeSlots(editRowForm.date, workingHours).length === 0 : false;
                  const cellCls = 'rounded-md border border-gray-200 px-2 py-1.5 text-xs w-full focus:outline-none focus:ring-1 focus:ring-[#E80819] bg-white';

                  if (isEditingRow) {
                    return (
                      <tr key={appt.id} className="bg-red-50/40">
                        <td className="px-3 py-3 space-y-1.5">
                          <input className={cellCls} value={editRowForm.customer} onChange={(e) => setEditRowForm((f) => ({ ...f, customer: e.target.value }))} placeholder={t.customer} autoFocus />
                          <input type="tel" className={cellCls} value={editRowForm.customerPhone} onChange={(e) => setEditRowForm((f) => ({ ...f, customerPhone: e.target.value }))} placeholder="+389 70 ..." />
                        </td>
                        <td className="px-3 py-3 space-y-1.5">
                          <DatePicker value={editRowForm.date} onChange={(v) => setEditRowForm((f) => ({ ...f, date: v }))} placeholder="Date" className="w-full" />
                          <select className={`${cellCls} ${rowDayIsClosed ? 'text-gray-400' : ''}`} value={editRowForm.time} onChange={(e) => setEditRowForm((f) => ({ ...f, time: e.target.value }))} disabled={rowDayIsClosed}>
                            <option value="">— {t.selectTime} —</option>
                            {rowTimeSlots.map((s) => <option key={s} value={s}>{s}</option>)}
                          </select>
                        </td>
                        <td className="px-3 py-3 space-y-1.5">
                          <select className={cellCls} value={editRowForm.serviceId} onChange={(e) => setEditRowForm((f) => ({ ...f, serviceId: e.target.value }))}>
                            <option value="">{t.chooseService}</option>
                            {services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                          </select>
                          <select className={cellCls} value={editRowForm.staffId} onChange={(e) => setEditRowForm((f) => ({ ...f, staffId: e.target.value }))}>
                            <option value="">— {t.allEmployees} —</option>
                            {staff.map((s) => <option key={s.id} value={s.id}>{s.firstName} {s.lastName}</option>)}
                          </select>
                        </td>
                        <td className="px-3 py-3 text-xs text-gray-400">—</td>
                        <td className="px-3 py-3 text-xs text-gray-400">—</td>
                        <td className="px-3 py-3 text-xs text-gray-400">—</td>
                        <td className="pr-3 py-3">
                          <div className="flex gap-1 justify-center">
                            <button
                              onClick={saveRowEdit}
                              disabled={rowSaving || !editRowForm.customer.trim() || !editRowForm.serviceId || !editRowForm.date || !editRowForm.time}
                              className="p-1.5 rounded-lg bg-[#E80819] text-white hover:bg-[#cc0614] disabled:opacity-50 transition-colors"
                              title={t.save}
                            >
                              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                              </svg>
                            </button>
                            <button
                              onClick={cancelRowEdit}
                              className="p-1.5 rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50 transition-colors"
                              title={t.cancel}
                            >
                              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                              </svg>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  }

                  const isCancelled = appt.status === 'cancelled';
                  const statusLabel = isCancelled
                    ? appt.cancellationInitiator === 'business'
                      ? t.bookingStatusCancelledWithNotif ?? 'Cancelled with notification'
                      : appt.cancellationInitiator === 'customer'
                        ? t.bookingStatusCancelledWithoutNotif ?? 'Cancelled without notification'
                        : t.bookingStatusCancelled ?? 'Cancelled'
                    : t.bookingStatusConfirmed ?? 'Confirmed';

                  return (
                    <tr key={appt.id} className={`hover:bg-gray-50/60 transition-colors ${appt.isPast || isCancelled ? 'opacity-40' : ''}`}>
                      <td className="px-5 py-4">
                        <div className="font-medium text-gray-900 flex items-center gap-1.5">
                          {appt.isRecurring && (
                            <svg className="w-3.5 h-3.5 text-blue-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                            </svg>
                          )}
                          {appt.customer}
                        </div>
                        <div className="text-xs text-gray-400 mt-0.5 tabular-nums">{formatPhone(appt.customerPhone)}</div>
                      </td>
                      <td className="px-5 py-4 whitespace-nowrap">
                        <div className="font-medium text-gray-900">{formatDate(appt.date)}</div>
                        <div className="text-xs text-[#E80819] font-medium mt-0.5">{appt.time}</div>
                      </td>
                      <td className="px-5 py-4">
                        <p className="text-gray-700">{appt.service}</p>
                        {appt.staffName && (
                          <p className="text-xs text-gray-400 mt-0.5">{t.withStaff ?? 'with'} {appt.staffName}</p>
                        )}
                      </td>
                      <td className="px-5 py-4">
                        {appt.servicePrice != null && appt.servicePrice > 0
                          ? <p className="text-gray-700 tabular-nums">{appt.servicePrice} МКД</p>
                          : <p className="text-gray-300">—</p>
                        }
                        {appt.depositAmount != null && appt.depositAmount > 0 && (
                          <p className="text-xs text-gray-400 mt-0.5 tabular-nums">💰 {appt.depositAmount} МКД</p>
                        )}
                      </td>
                      <td className="px-5 py-4 whitespace-nowrap text-xs text-gray-500">
                        <div>{appt.createdAt ? MK_DATETIME_FMT.format(new Date(appt.createdAt)) : '—'}</div>
                        {appt.bookingToken && (
                          <div className="font-mono text-gray-400 mt-0.5 text-xs break-all">{appt.bookingToken}</div>
                        )}
                      </td>
                      {/* STATUS */}
                      <td className="px-5 py-4">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap ${isCancelled ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-700'}`}>
                          {statusLabel}
                        </span>
                      </td>
                      {/* Three-dot action menu */}
                      <td className="pr-4 py-4">
                        {!appt.isPast && !isCancelled && (
                          <div className="relative flex justify-end" ref={openMenuId === appt.id ? menuRef : undefined}>
                            <button
                              onClick={() => setOpenMenuId((v) => v === appt.id ? null : appt.id)}
                              className="flex items-center justify-center w-8 h-8 rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50 transition-colors"
                            >
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 5v.01M12 12v.01M12 19v.01" />
                              </svg>
                            </button>
                            {openMenuId === appt.id && (
                              <div className="absolute right-0 top-full mt-1 z-20 w-40 bg-white rounded-xl border border-gray-200 shadow-lg py-1 text-sm">
                                <button
                                  onClick={() => { setOpenMenuId(null); openEditModal(appt); }}
                                  className="w-full flex items-center gap-2 px-3 py-2 text-gray-700 hover:bg-gray-50 transition-colors"
                                >
                                  <svg className="w-3.5 h-3.5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                                  </svg>
                                  {t.updateAppointment ?? 'Edit'}
                                </button>
                                <button
                                  onClick={() => { setOpenMenuId(null); setCancelModalId(appt.id); }}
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
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>

      {/* ─── Add / Edit Modal ─── */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4 overflow-y-auto" onClick={closeModal}>
          <div className="bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl w-full max-w-md p-5 sm:p-6 max-h-[92vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-bold text-gray-900">{editingApptId ? (t.updateAppointment ?? 'Edit Appointment') : t.addAppointment}</h2>
              <button onClick={closeModal} className="p-1.5 rounded-lg hover:bg-gray-100 transition-colors">
                <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="space-y-4">
              {/* Customer */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className={labelCls.replace(' mb-1', '')}>{t.customer}</label>
                  <span className="text-xs text-gray-400">{form.customer.length}/30</span>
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
                  <p className="mt-1 text-xs text-gray-400">{t.phoneFormatHint}</p>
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
                  <p className="mt-1 text-xs text-red-500 flex items-center gap-1">
                    <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    {t.closedOnDay}
                  </p>
                )}
                {form.date && !dayIsClosed && dateIsBlocked && (
                  <p className="mt-1 text-xs text-amber-600 flex items-center gap-1">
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
                  className={`${inputCls} ${!form.date || dayIsClosed ? 'text-gray-400' : ''}`}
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
                      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full transition-colors duration-150 ${recurring.enabled ? 'bg-[#E80819]' : 'bg-gray-200'}`}
                    >
                      <span className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-150 ${recurring.enabled ? 'translate-x-4' : 'translate-x-0'}`} />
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
                className="flex-1 rounded-lg bg-[#E80819] px-4 py-2 text-sm font-semibold text-white hover:bg-[#cc0614] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {saving ? '...' : t.save}
              </button>
              <button onClick={closeModal} className="flex-1 rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors">
                {t.cancel}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── Cancel confirmation modal (with SMS option) ─── */}
      {cancelModalId && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <button
            aria-label="Close"
            onClick={() => { setCancelModalId(null); setCancelSmsMessage(''); setCancelSendSms(true); }}
            className="absolute inset-0 bg-black/40 backdrop-blur-sm"
          />
          <div className="relative w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl ring-1 ring-gray-200 p-5 sm:p-6">
            <div className="flex items-start gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-red-50 flex items-center justify-center flex-shrink-0">
                <svg className="w-5 h-5 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" />
                </svg>
              </div>
              <div>
                <h3 className="text-base font-semibold text-gray-900">
                  {t.cancelAppointment ?? 'Cancel appointment'}?
                </h3>
                <p className="text-sm text-gray-500 mt-0.5">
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
                onClick={() => setCancelSendSms((v) => !v)}
                className={`relative w-9 h-5 rounded-full transition-colors flex-shrink-0 ${cancelSendSms ? 'bg-[#E80819]' : 'bg-gray-200'}`}
              >
                <span className={`absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform ${cancelSendSms ? 'translate-x-4' : ''}`} />
              </button>
              <span className="text-sm text-gray-700">{t.sendSmsNotification ?? 'Send SMS notification to customer'}</span>
            </label>

            {/* Optional message textarea */}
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
                onClick={() => { setCancelModalId(null); setCancelSmsMessage(''); setCancelSendSms(true); }}
                className="flex-1 py-2.5 rounded-xl border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50 active:bg-gray-100 transition-colors"
              >
                {t.cancel ?? 'Cancel'}
              </button>
              <button
                onClick={() => handleCancelAppointment(cancelModalId)}
                disabled={cancelling}
                className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-sm font-semibold text-white transition-colors active:scale-[0.98]"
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
