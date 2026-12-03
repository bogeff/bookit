'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useLanguage } from '@/contexts/LanguageContext';
import Toast, { ToastState } from '@/components/Toast';
import DatePicker from '@/components/DatePicker';
import { ErrorState, Skeleton } from '@bookit/ui';
import { readServiceSnapshot } from '@bookit/utils';

interface StaffMember {
  id: string;
  firstName: string;
  lastName: string;
  isActive: boolean;
  photoUrl?: string;
}

interface CalSlot {
  id: string;
  day: number;
  startHour: number;
  durationHours: number;
  type: 'appointment' | 'busy';
  title: string;
  subtitle?: string;
  employeeId: string;
  origDate: string;
  origTime: string;
  // Display extras
  timeRange: string;
  staffPhotoUrl?: string;
  staffInitials: string;
  staffColorIdx: number; // -1 = single-staff default (blue), 0+ = per-employee palette
}

const MK_MONTHS = ['Јануари', 'Февруари', 'Март', 'Април', 'Мај', 'Јуни', 'Јули', 'Август', 'Септември', 'Октомври', 'Ноември', 'Декември'];
const HOURS = Array.from({ length: 13 }, (_, i) => i + 8); // 08:00–20:00
const COLORS = ['bg-purple-500', 'bg-ok/100', 'bg-orange-500', 'bg-rose-500', 'bg-cyan-500', 'bg-warn/100'];
const HOUR_H_BASE = 72; // px per hour row for long days (8+ hours)
const FIRST_HOUR = HOURS[0]; // 8

// Per-employee event palette (light bg, coloured text + border + avatar dot)
const EVENT_BG     = ['bg-purple-100', 'bg-ok/10', 'bg-orange-100', 'bg-rose-100', 'bg-cyan-100', 'bg-warn/10'];
const EVENT_TEXT   = ['text-purple-800', 'text-emerald-800', 'text-orange-800', 'text-rose-800', 'text-cyan-800', 'text-warn'];
const EVENT_BORDER = ['border-purple-500', 'border-emerald-500', 'border-orange-500', 'border-rose-500', 'border-cyan-500', 'border-amber-500'];
const EVENT_AVATAR = ['bg-purple-500', 'bg-ok/100', 'bg-orange-500', 'bg-rose-500', 'bg-cyan-500', 'bg-warn/100'];

function getMonday(d: Date): Date {
  const dt = new Date(d);
  const day = dt.getDay();
  const diff = dt.getDate() - day + (day === 0 ? -6 : 1);
  dt.setDate(diff);
  dt.setHours(0, 0, 0, 0);
  return dt;
}

function addDays(d: Date, n: number): Date {
  const dt = new Date(d);
  dt.setDate(dt.getDate() + n);
  return dt;
}

function isSameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

// Computes left/right % offsets for concurrent slots so they sit side-by-side.
function layoutDay(daySlots: CalSlot[]): Array<{ s: CalSlot; leftPct: number; rightPct: number }> {
  if (!daySlots.length) return [];
  const sorted = [...daySlots].sort((a, b) => a.startHour - b.startHour);
  const cols: number[] = []; // tracks end-hour of the last slot placed in each column
  const slotCol = new Map<string, number>();
  for (const slot of sorted) {
    const end = slot.startHour + slot.durationHours;
    let col = cols.findIndex((e) => e <= slot.startHour);
    if (col === -1) { col = cols.length; cols.push(end); } else cols[col] = end;
    slotCol.set(slot.id, col);
  }
  return sorted.map((s) => {
    const col = slotCol.get(s.id) ?? 0;
    const slotEnd = s.startHour + s.durationHours;
    // Count only the columns that actually overlap this slot's time range
    const concurrentCols = cols.filter((_, ci) =>
      sorted.filter((x) => slotCol.get(x.id) === ci)
            .some((x) => x.startHour < slotEnd && x.startHour + x.durationHours > s.startHour)
    ).length || 1;
    return {
      s,
      leftPct:  (col / concurrentCols) * 100,
      rightPct: ((concurrentCols - col - 1) / concurrentCols) * 100,
    };
  });
}

const MK_TIME_FMT = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Europe/Skopje',
});
const MK_DATE_FMT2 = new Intl.DateTimeFormat('en-CA', {
  year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Europe/Skopje',
});

function toDateStr(d: Date): string { return MK_DATE_FMT2.format(d); }
function toTimeStr(d: Date): string { return MK_TIME_FMT.format(d); }

function bookingToSlot(
  b: Record<string, unknown>,
  weekStart: Date,
  staffList: StaffMember[],
): CalSlot | null {
  if ((b.status as string) === 'cancelled') return null;
  const start = new Date(b.startTime as string);
  const end = new Date(b.endTime as string);

  const startDateStr = MK_DATE_FMT2.format(start);
  const weekStartStr = MK_DATE_FMT2.format(weekStart);
  const localDate = new Date(startDateStr + 'T00:00:00');
  const weekStartLocal = new Date(weekStartStr + 'T00:00:00');
  const diffMs = localDate.getTime() - weekStartLocal.getTime();
  const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays < 0 || diffDays > 6) return null;

  const startTimeStr = MK_TIME_FMT.format(start);
  const endTimeStr = MK_TIME_FMT.format(end);
  const [skH, skM] = startTimeStr.split(':').map(Number);
  const startHour = skH + skM / 60;
  const durationHours = Math.max(0.25, (end.getTime() - start.getTime()) / (1000 * 60 * 60));

  const snap = readServiceSnapshot(b.serviceSnapshot);
  const svc = b.service as { name?: string } | undefined;

  const staffId = (b.staffId as string) || '';
  const staffIndex = staffList.findIndex((s) => s.id === staffId);
  const staffMember = staffIndex >= 0 ? staffList[staffIndex] : null;
  const initials = staffMember
    ? `${staffMember.firstName[0] ?? ''}${staffMember.lastName[0] ?? ''}`.toUpperCase()
    : '?';
  // Use palette only when there are multiple staff members
  const colorIdx = staffList.length > 1 ? (staffIndex >= 0 ? staffIndex : 0) : -1;

  return {
    id: b.id as string,
    day: diffDays,
    startHour,
    durationHours,
    type: 'appointment',
    title: (b.customerName as string) || '—',
    subtitle: svc?.name ?? snap.name,
    employeeId: staffId || 'all',
    origDate: toDateStr(start),
    origTime: toTimeStr(start),
    timeRange: `${startTimeStr} – ${endTimeStr}`,
    staffPhotoUrl: staffMember?.photoUrl,
    staffInitials: initials,
    staffColorIdx: colorIdx,
  };
}

interface BusinessHourEntry {
  dayOfWeek: string; // e.g. "MONDAY"
  openTime: string;  // "HH:MM"
  closeTime: string; // "HH:MM"
}

const DOW_MAP: Record<string, number> = {
  SUNDAY: 0, MONDAY: 1, TUESDAY: 2, WEDNESDAY: 3, THURSDAY: 4, FRIDAY: 5, SATURDAY: 6,
};

export default function SchedulePage() {
  const { t } = useLanguage();

  const [weekStart, setWeekStart] = useState(() => getMonday(new Date()));
  const [selectedEmpIds, setSelectedEmpIds] = useState<Set<string> | null>(null);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [slots, setSlots] = useState<CalSlot[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{ dayIdx: number; hour: number } | null>(null);
  const [selectedSlots, setSelectedSlots] = useState<Set<string>>(new Set());
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelMessage, setCancelMessage] = useState('');
  const [sendSms, setSendSms] = useState(true);
  const [apptServices, setApptServices] = useState<Array<{ id: string; name: string }>>([]);
  const [newApptModal, setNewApptModal] = useState(false);
  const [newApptForm, setNewApptForm] = useState({ customerName: '', customerPhone: '', serviceId: '', staffId: '', notes: '', date: '', time: '' });
  const [newApptSubmitting, setNewApptSubmitting] = useState(false);
  const [businessHours, setBusinessHours] = useState<BusinessHourEntry[]>([]);
  const [popupSlot, setPopupSlot] = useState<CalSlot | null>(null);
  const weekStartRef = useRef(weekStart);
  weekStartRef.current = weekStart;
  const staffRef = useRef<StaffMember[]>([]);
  staffRef.current = staff;

  const today = new Date();
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

  // Compute working hour range from business hours
  const workingDowSet = new Set(businessHours.map((h) => DOW_MAP[h.dayOfWeek] ?? -1));
  const hourRange = businessHours.length > 0
    ? (() => {
        const opens = businessHours.map((h) => parseInt(h.openTime.split(':')[0], 10));
        const closes = businessHours.map((h) => {
          const [hh, mm] = h.closeTime.split(':').map(Number);
          return mm > 0 ? hh + 1 : hh;
        });
        return Array.from({ length: Math.max(...closes) - Math.min(...opens) }, (_, i) => i + Math.min(...opens));
      })()
    : HOURS;
  const FIRST_HOUR_DYN = hourRange[0] ?? FIRST_HOUR;
  // Scale rows taller for short days so the grid fills the viewport
  const HOUR_H = hourRange.length > 0 && hourRange.length < 8
    ? Math.max(HOUR_H_BASE, Math.floor(560 / hourRange.length))
    : HOUR_H_BASE;

  const rebuildSlots = useCallback((bookings: Array<Record<string, unknown>>, ws: Date, staffList: StaffMember[]) => {
    const built = bookings
      .map((b) => bookingToSlot(b, ws, staffList))
      .filter(Boolean) as CalSlot[];
    setSlots(built);
  }, []);

  // ── Load staff, appointments, services, and business hours ───────────────
  const loadAll = useCallback(() => {
    setLoading(true);
    setLoadError(false);
    return Promise.all([
      fetch('/api/client/staff').then((r) => r.json()),
      fetch('/api/client/appointments?showPast=true').then((r) => r.json()),
      fetch('/api/client/services').then((r) => r.json()),
      fetch('/api/client/business/hours').then((r) => r.json()),
    ])
      .then(([staffJson, apptJson, svcJson, hoursJson]) => {
        let staffList: StaffMember[] = [];
        if (staffJson.success) {
          staffList = (staffJson.data as Array<Record<string, unknown>>).map((s) => ({
            id: s.id as string,
            firstName: s.firstName as string,
            lastName: s.lastName as string,
            isActive: s.isActive as boolean,
            photoUrl: s.photoUrl as string | undefined,
          }));
          setStaff(staffList);
          setSelectedEmpIds(new Set(staffList.map((s) => s.id)));
        }
        if (apptJson.success) {
          const raw = Array.isArray(apptJson.data) ? apptJson.data : [];
          rebuildSlots(raw, weekStartRef.current, staffList);
        }
        if (svcJson.success) {
          setApptServices(
            (svcJson.data as Array<Record<string, unknown>>)
              .filter((s) => s.isActive)
              .map((s) => ({ id: s.id as string, name: s.name as string }))
          );
        }
        if (hoursJson.success && Array.isArray(hoursJson.data?.hours)) {
          setBusinessHours(hoursJson.data.hours as BusinessHourEntry[]);
        } else if (hoursJson.success && Array.isArray(hoursJson.data)) {
          setBusinessHours(hoursJson.data as BusinessHourEntry[]);
        }
      })
      // A failed load must not read as a free diary. → Backlog IMP-41, §9 F-8
      .catch(() => setLoadError(true))
      .finally(() => setLoading(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { void loadAll(); }, [loadAll]);

  // Rebuild slots for new week
  useEffect(() => {
    fetch('/api/client/appointments?showPast=true')
      .then((r) => r.json())
      .then((json) => {
        if (json.success) {
          const raw = Array.isArray(json.data) ? json.data : [];
          rebuildSlots(raw, weekStart, staffRef.current);
        }
      })
      .catch(() => {});
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weekStart]);

  // Re-fetch when tab becomes visible (e.g. after customer pays deposit in another tab)
  useEffect(() => {
    function handleVisibility() {
      if (document.visibilityState !== 'visible') return;
      fetch('/api/client/appointments?showPast=true')
        .then((r) => r.json())
        .then((json) => {
          if (json.success) {
            const raw = Array.isArray(json.data) ? json.data : [];
            rebuildSlots(raw, weekStartRef.current, staffRef.current);
          }
        })
        .catch(() => {});
    }
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [rebuildSlots]);

  const allInactive = staff.length > 0 && staff.every((s) => !s.isActive);

  const visibleSlots = selectedEmpIds === null
    ? slots
    : slots.filter((s) => selectedEmpIds.has(s.employeeId));

  function dayShortLabel(d: Date) {
    const labels = [t.daySun, t.dayMon, t.dayTue, t.dayWed, t.dayThu, t.dayFri, t.daySat];
    return labels[d.getDay()];
  }

  function weekRangeLabel() {
    const start = days[0];
    const end = days[6];
    return `${start.getDate()} — ${end.getDate()} ${MK_MONTHS[end.getMonth()]} ${end.getFullYear()}`;
  }

  // ── Drag-drop handlers ────────────────────────────────────────────────────
  function handleDragStart(e: React.DragEvent, slot: CalSlot) {
    setDraggingId(slot.id);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('slotId', slot.id);
  }

  function handleDragEnd() {
    setDraggingId(null);
    setDropTarget(null);
  }

  async function handleDrop(e: React.DragEvent, dayIdx: number, hour: number) {
    e.preventDefault();
    setDropTarget(null);
    const slotId = e.dataTransfer.getData('slotId') || draggingId;
    if (!slotId) return;

    const slot = slots.find((s) => s.id === slotId);
    if (!slot) return;
    if (slot.day === dayIdx && Math.floor(slot.startHour) === hour) return;

    const newDay = addDays(weekStartRef.current, dayIdx);
    const newDate = toDateStr(newDay);
    const minutes = Math.round((slot.startHour % 1) * 60);
    const newTime = `${String(hour).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;

    setSlots((prev) => prev.map((s) =>
      s.id === slotId ? { ...s, day: dayIdx, startHour: hour + minutes / 60, origDate: newDate, origTime: newTime } : s
    ));
    setDraggingId(null);

    try {
      const res = await fetch(`/api/client/appointments/${slotId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date: newDate, time: newTime }),
      });
      if (!res.ok) throw new Error();
    } catch {
      setSlots((prev) => prev.map((s) => s.id === slotId ? slot : s));
      setToast({ message: t.saveFailed, type: 'error' });
    }
  }

  // ── Duration adjustment ───────────────────────────────────────────────────
  async function adjustDuration(slot: CalSlot, deltaMin: number) {
    const currentMin = Math.round(slot.durationHours * 60);
    const newMin = Math.max(15, currentMin + deltaMin);
    if (newMin === currentMin) return;

    const newDurationHours = newMin / 60;
    const [startH, startM] = slot.origTime.split(':').map(Number);
    const totalEndMin = startH * 60 + startM + newMin;
    const endH = Math.floor(totalEndMin / 60) % 24;
    const endM = totalEndMin % 60;
    const endTimeStr = `${String(endH).padStart(2, '0')}:${String(endM).padStart(2, '0')}`;
    const newTimeRange = `${slot.origTime} – ${endTimeStr}`;

    setSlots((prev) => prev.map((s) => s.id === slot.id ? { ...s, durationHours: newDurationHours, timeRange: newTimeRange } : s));

    try {
      const res = await fetch(`/api/client/appointments/${slot.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date: slot.origDate, time: slot.origTime, durationMinutes: newMin }),
      });
      if (!res.ok) throw new Error();
      // Re-fetch to keep local state in sync with server
      const apptRes = await fetch('/api/client/appointments?showPast=true');
      const apptJson = await apptRes.json();
      if (apptJson.success) {
        const raw = Array.isArray(apptJson.data) ? apptJson.data : [];
        rebuildSlots(raw, weekStartRef.current, staffRef.current);
      }
    } catch {
      setSlots((prev) => prev.map((s) => s.id === slot.id ? slot : s));
      setToast({ message: t.saveFailed, type: 'error' });
    }
  }

  // ── Multi-select cancel ────────────────────────────────────────────────────
  function toggleSlotSelection(id: string) {
    setSelectedSlots((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function cancelSelected() {
    setCancelling(true);
    try {
      const ids = Array.from(selectedSlots);
      await Promise.all(
        ids.map((id) =>
          fetch(`/api/client/appointments/${id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              status: 'cancelled',
              ...(sendSms && cancelMessage.trim() ? { smsMessage: cancelMessage.trim() } : {}),
              sendSmsNotification: sendSms,
            }),
          })
        )
      );
      setSlots((prev) => prev.filter((s) => !selectedSlots.has(s.id)));
      setSelectedSlots(new Set());
      setCancelConfirmOpen(false);
      setCancelMessage('');
      setToast({ message: t.appointmentCancelled ?? 'Appointments cancelled', type: 'success' });
    } catch {
      setToast({ message: t.saveFailed, type: 'error' });
    } finally {
      setCancelling(false);
    }
  }

  function toggleEmp(id: string) {
    setSelectedEmpIds((prev) => {
      const base = prev ?? new Set(staffRef.current.map((s) => s.id));
      const next = new Set(base);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  // ── Tap-to-create ─────────────────────────────────────────────────────────
  function handleCellClick(e: React.MouseEvent<HTMLDivElement>, dayIdx: number) {
    if (draggingId) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const y = e.clientY - rect.top;
    const rawMin = (y / HOUR_H) * 60;
    const snapped = Math.round(rawMin / 30) * 30;
    const hour = FIRST_HOUR_DYN + Math.floor(snapped / 60);
    const minute = snapped % 60;
    const clampedHour = Math.max(FIRST_HOUR_DYN, Math.min(FIRST_HOUR_DYN + hourRange.length - 1, hour));
    const date = toDateStr(days[dayIdx]);
    const time = `${String(clampedHour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
    setNewApptForm({ customerName: '', customerPhone: '', serviceId: '', staffId: '', notes: '', date, time });
    setNewApptModal(true);
  }

  async function handleNewAppt() {
    const { customerName, customerPhone, serviceId, staffId, notes, date, time } = newApptForm;
    if (!customerName.trim() || !customerPhone.trim() || !serviceId || !date || !time) return;
    setNewApptSubmitting(true);
    try {
      const body: Record<string, string> = {
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        serviceId,
        date,
        time,
      };
      if (staffId) body.staffId = staffId;
      if (notes.trim()) body.notes = notes.trim();
      const res = await fetch('/api/client/appointments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error?.message ?? 'Failed');
      setNewApptModal(false);
      setToast({ message: t.appointmentSaved ?? 'Appointment saved', type: 'success' });
      const apptRes = await fetch('/api/client/appointments?showPast=true');
      const apptJson = await apptRes.json();
      if (apptJson.success) {
        rebuildSlots(Array.isArray(apptJson.data) ? apptJson.data : [], weekStartRef.current, staffRef.current);
      }
    } catch (err) {
      setToast({ message: (err as Error).message || t.saveFailed, type: 'error' });
    } finally {
      setNewApptSubmitting(false);
    }
  }

  // ── Slot card renderer ────────────────────────────────────────────────────
  function renderSlotCard(s: CalSlot) {
    const idx = s.staffColorIdx;
    const bg     = idx >= 0 ? EVENT_BG[idx % EVENT_BG.length]         : 'bg-link/10';
    const text   = idx >= 0 ? EVENT_TEXT[idx % EVENT_TEXT.length]     : 'text-blue-800';
    const border = idx >= 0 ? EVENT_BORDER[idx % EVENT_BORDER.length] : 'border-blue-500';
    const avatar = idx >= 0 ? EVENT_AVATAR[idx % EVENT_AVATAR.length] : 'bg-link/100';
    const isSelected = selectedSlots.has(s.id);

    return (
      <div
        key={s.id}
        draggable
        onDragStart={(e) => handleDragStart(e, s)}
        onDragEnd={handleDragEnd}
        onClick={(e) => { e.stopPropagation(); setPopupSlot(s); }}
        className={`h-full rounded-md px-1.5 py-1 text-xs leading-snug cursor-pointer select-none group w-full relative overflow-hidden ${
          draggingId === s.id ? 'opacity-50' : ''
        } ${bg} ${text} border-l-2 ${border} ${isSelected ? 'ring-2 ring-red-400 ring-inset' : ''}`}
      >
        {/* Selection checkbox — click to toggle bulk-cancel selection */}
        <div
          onClick={(e) => { e.stopPropagation(); toggleSlotSelection(s.id); }}
          className={`absolute top-0.5 right-0.5 w-4 h-4 rounded-full flex items-center justify-center transition-all cursor-pointer z-10 ${
            isSelected ? 'bg-danger/100' : 'bg-surface/70 opacity-0 group-hover:opacity-100'
          }`}
        >
          {isSelected ? (
            <svg className="w-2.5 h-2.5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
            </svg>
          ) : (
            <div className="w-3 h-3 rounded-full border border-line/25" />
          )}
        </div>
        {/* Top row: title + staff thumbnail */}
        <div className="flex items-start justify-between gap-1 pr-4">
          <div className="font-semibold truncate flex-1 min-w-0">{s.title}</div>
          <div className="shrink-0">
            {s.staffPhotoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={s.staffPhotoUrl}
                alt={s.staffInitials}
                className="w-4 h-4 rounded-full object-cover ring-1 ring-white"
              />
            ) : (
              <div className={`w-4 h-4 rounded-full ${avatar} flex items-center justify-center text-white text-[7px] font-bold ring-1 ring-white`}>
                {s.staffInitials}
              </div>
            )}
          </div>
        </div>
        {/* Time range */}
        <div className="text-[10px] opacity-60 mt-0.5">{s.timeRange}</div>
        {s.subtitle && <div className="opacity-70 truncate mt-0.5">{s.subtitle}</div>}
        {/* Duration controls */}
        <div className="mt-1 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
          <button
            onClick={(e) => { e.stopPropagation(); adjustDuration(s, -15); }}
            className="text-[10px] font-bold px-1 rounded bg-surface/60 hover:bg-surface/90 transition-colors leading-4"
            title="-15 min"
          >
            −
          </button>
          <span className="text-[10px] opacity-60">{Math.round(s.durationHours * 60)}m</span>
          <button
            onClick={(e) => { e.stopPropagation(); adjustDuration(s, 15); }}
            className="text-[10px] font-bold px-1 rounded bg-surface/60 hover:bg-surface/90 transition-colors leading-4"
            title="+15 min"
          >
            +
          </button>
        </div>
      </div>
    );
  }

  const apptInputCls = 'w-full rounded-lg border border-line/15 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand transition-colors bg-surface';
  const apptLabelCls = 'block text-xs font-medium text-ink-2 mb-1';
  const canSaveAppt = newApptForm.customerName.trim() && newApptForm.customerPhone.trim() && newApptForm.serviceId && newApptForm.date && newApptForm.time;

  // ── All employees inactive ────────────────────────────────────────────────
  if (!loading && allInactive) {
    return (
      <div className="p-6 sm:p-8 flex flex-col items-center justify-center min-h-[60vh] text-center">
        <div className="w-16 h-16 rounded-full bg-warn/10 flex items-center justify-center mb-4">
          <svg className="w-8 h-8 text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
        </div>
        <h2 className="text-xl font-bold text-ink">{t.allEmployeesInactive}</h2>
        <p className="mt-2 text-sm text-muted max-w-sm leading-relaxed">{t.allEmployeesInactiveDesc}</p>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-8">
      {/* Controls — pinned at top with fade-out edge */}
      <div className="sticky top-0 z-20 -mx-4 sm:-mx-8 px-4 sm:px-8 pt-3 pb-5 bg-surface" style={{ boxShadow: '0 8px 16px -8px rgba(0,0,0,0.06)' }}>
        <div className="absolute inset-x-0 bottom-0 h-5 bg-gradient-to-b from-white to-transparent pointer-events-none translate-y-full" />
      {/* Cancel selected bar */}
      {selectedSlots.size > 0 && (
        <div className="flex items-center justify-between gap-3 mb-3 px-3 py-2.5 rounded-xl bg-danger/10 border border-danger/30">
          <span className="text-sm text-danger font-medium">
            {selectedSlots.size} {t.selectedCount ?? 'selected'}
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setSelectedSlots(new Set())}
              className="text-sm text-muted hover:text-ink-2 transition-colors px-2 py-1"
            >
              {t.cancel ?? 'Cancel'}
            </button>
            <button
              onClick={() => setCancelConfirmOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-danger hover:bg-danger/90 text-white text-sm font-semibold transition-colors active:scale-95"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
              <span className="hidden sm:inline">{t.cancelAppointment ?? 'Cancel appointments'}</span>
              <span className="sm:hidden">{t.cancel ?? 'Cancel'}</span>
            </button>
          </div>
        </div>
      )}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        {/* Employee thumbnails — replace date range string; click to toggle visibility */}
        {staff.length > 0 ? (
          <div className="flex items-center gap-1.5 flex-wrap">
            {staff.map((s, i) => {
              const isSelected = selectedEmpIds === null || selectedEmpIds.has(s.id);
              return (
                <button
                  key={s.id}
                  onClick={() => toggleEmp(s.id)}
                  title={`${s.firstName} ${s.lastName}`}
                  className={`shrink-0 transition-opacity ${!isSelected ? 'opacity-30' : ''}`}
                >
                  {s.photoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={s.photoUrl}
                      alt={`${s.firstName[0]}${s.lastName[0]}`}
                      className="w-7 h-7 rounded-full object-cover ring-2 ring-white"
                    />
                  ) : (
                    <div className={`w-7 h-7 rounded-full ${COLORS[i % COLORS.length]} flex items-center justify-center text-white text-[10px] font-bold`}>
                      {s.firstName[0]}{s.lastName[0]}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        ) : (
          <div />
        )}

        {/* Week navigation */}
        <div className="flex items-center gap-1 flex-shrink-0">
          <button
            onClick={() => setWeekStart((d) => addDays(d, -7))}
            className="p-2 rounded-lg border border-line/15 hover:bg-line/[.04] active:bg-line/[.06] transition-colors"
            aria-label="Previous week"
          >
            <svg className="w-4 h-4 text-muted" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <button
            onClick={() => setWeekStart(getMonday(new Date()))}
            className="px-3 py-2 rounded-lg border border-line/15 text-sm font-medium text-ink-2 hover:bg-line/[.04] active:bg-line/[.06] transition-colors"
          >
            {t.today}
          </button>
          <button
            onClick={() => setWeekStart((d) => addDays(d, 7))}
            className="p-2 rounded-lg border border-line/15 hover:bg-line/[.04] active:bg-line/[.06] transition-colors"
            aria-label="Next week"
          >
            <svg className="w-4 h-4 text-muted" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </button>
        </div>
      </div>
      </div>

      {loadError ? (
        <div className="rounded-xl border border-line/15 bg-surface">
          <ErrorState
            title={t.couldNotLoadSchedule ?? 'Could not load the schedule'}
            description={t.couldNotLoadDesc ?? 'The diary could not be reached. That is not the same as a day with nothing booked.'}
            onRetry={() => { void loadAll(); }}
            retryLabel={t.retry ?? 'Try again'}
          />
        </div>
      ) : loading ? (
        <div className="rounded-xl border border-line/15 bg-surface p-4">
          <Skeleton className="h-[480px] w-full rounded-lg" />
        </div>
      ) : (
        /* Calendar grid */
        <div className="bg-surface rounded-xl border border-line/15 overflow-x-auto">
          <div className="min-w-[760px]">
          {/* Day header row */}
          <div
            className="grid border-b border-line/10 sticky top-0 bg-surface z-10"
            style={{ gridTemplateColumns: '56px repeat(7, minmax(96px, 1fr))' }}
          >
            <div className="h-12 border-r border-line/10" />
            {days.map((d, i) => {
              const isToday = isSameDay(d, today);
              return (
                <div
                  key={i}
                  className={`h-12 flex flex-col items-center justify-center border-r border-line/10 last:border-r-0 ${isToday ? 'bg-link/10' : ''}`}
                >
                  <span className={`text-xs font-semibold uppercase tracking-wide ${isToday ? 'text-link' : 'text-faint'}`}>
                    {dayShortLabel(d)}
                  </span>
                  <span className={`text-sm font-bold leading-none mt-0.5 ${isToday ? 'text-link' : 'text-ink-2'}`}>
                    {d.getDate()}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Absolute-positioned time body */}
          <div
            className="grid"
            style={{ gridTemplateColumns: '56px repeat(7, minmax(96px, 1fr))' }}
          >
            {/* Time labels column */}
            <div className="border-r border-line/10 relative shrink-0" style={{ height: hourRange.length * HOUR_H }}>
              {hourRange.map((hour, i) => (
                <div
                  key={hour}
                  className="absolute left-0 right-0 flex items-start justify-end pr-3 pt-2 border-b border-line/[.06] last:border-0"
                  style={{ top: i * HOUR_H, height: HOUR_H }}
                >
                  <span className="text-xs text-faint font-medium">{hour}:00</span>
                </div>
              ))}
            </div>

            {/* Day columns */}
            {days.map((d, dayIdx) => {
              const isToday = isSameDay(d, today);
              const daySlots = visibleSlots.filter((s) => s.day === dayIdx);
              const laid = layoutDay(daySlots);
              const dayOfWeek = d.getDay(); // 0=Sun
              const isWorkingDay = workingDowSet.size === 0 || workingDowSet.has(dayOfWeek);

              // Set of hour-row indices that have at least one booking
              const bookedHours = new Set(daySlots.map((s) => Math.floor(s.startHour)));

              return (
                <div
                  key={dayIdx}
                  className={`border-r border-line/10 last:border-r-0 relative cursor-crosshair ${isToday ? 'bg-link/10/30' : ''}`}
                  style={{ height: hourRange.length * HOUR_H }}
                  onClick={(e) => handleCellClick(e, dayIdx)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    const rect = e.currentTarget.getBoundingClientRect();
                    const y = e.clientY - rect.top;
                    const h = Math.max(FIRST_HOUR_DYN, Math.min(FIRST_HOUR_DYN + hourRange.length - 1, FIRST_HOUR_DYN + Math.floor(y / HOUR_H)));
                    setDropTarget({ dayIdx, hour: h });
                  }}
                  onDragLeave={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget as Node)) setDropTarget(null);
                  }}
                  onDrop={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const y = e.clientY - rect.top;
                    const h = Math.max(FIRST_HOUR_DYN, Math.min(FIRST_HOUR_DYN + hourRange.length - 1, FIRST_HOUR_DYN + Math.floor(y / HOUR_H)));
                    handleDrop(e, dayIdx, h);
                  }}
                >
                  {/* Non-working day overlay: green diagonal stripes */}
                  {!isWorkingDay && (
                    <div
                      className="absolute inset-0 pointer-events-none z-[1]"
                      style={{
                        background: 'repeating-linear-gradient(45deg, rgba(34,197,94,0.12) 0px, rgba(34,197,94,0.12) 4px, transparent 4px, transparent 16px)',
                      }}
                    />
                  )}

                  {/* Hour grid lines + blocked-slot tinting + drop highlight */}
                  {hourRange.map((hour, i) => {
                    const isDropTarget = dropTarget?.dayIdx === dayIdx && dropTarget?.hour === hour;
                    const isBooked = isWorkingDay && bookedHours.has(hour);
                    return (
                      <div
                        key={hour}
                        className={`absolute left-0 right-0 border-b border-line/[.06] last:border-0 pointer-events-none transition-colors ${
                          isDropTarget ? 'bg-danger/10 ring-1 ring-inset ring-red-300' : ''
                        }`}
                        style={{
                          top: i * HOUR_H,
                          height: HOUR_H,
                          background: isDropTarget
                            ? undefined
                            : isBooked
                              ? 'repeating-linear-gradient(45deg, rgba(250,204,21,0.18) 0px, rgba(250,204,21,0.18) 4px, transparent 4px, transparent 16px)'
                              : undefined,
                        }}
                      />
                    );
                  })}

                  {/* Slots — absolutely positioned so height = duration × HOUR_H */}
                  {laid.map(({ s, leftPct, rightPct }) => {
                    const top = (s.startHour - FIRST_HOUR_DYN) * HOUR_H;
                    const height = Math.max(s.durationHours * HOUR_H, 28);
                    return (
                      <div
                        key={s.id}
                        className="absolute overflow-hidden"
                        style={{
                          top,
                          height,
                          left: `calc(${leftPct}% + 2px)`,
                          right: `calc(${rightPct}% + 2px)`,
                          zIndex: draggingId === s.id ? 20 : 10,
                        }}
                      >
                        {renderSlotCard(s)}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
          </div>
        </div>
      )}

      {/* Cancel confirmation modal */}
      {cancelConfirmOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <button
            aria-label="Close"
            onClick={() => { setCancelConfirmOpen(false); setCancelMessage(''); }}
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
                  {t.cancelAppointment ?? 'Cancel appointments'}?
                </h3>
                <p className="text-sm text-muted mt-0.5">
                  {t.cancelSelectedConfirm ?? `Are you sure you want to cancel ${selectedSlots.size} appointment(s)? This cannot be undone.`}
                </p>
              </div>
            </div>

            {/* SMS notification toggle */}
            <label className="flex items-center gap-2.5 mb-3 cursor-pointer select-none">
              <button
                type="button"
                role="switch"
                aria-checked={sendSms}
                onClick={() => setSendSms((v) => !v)}
                className={`relative w-9 h-5 rounded-full transition-colors flex-shrink-0 ${sendSms ? 'bg-brand' : 'bg-line/10'}`}
              >
                <span className={`absolute top-0.5 left-0.5 w-4 h-4 bg-surface rounded-full shadow transition-transform ${sendSms ? 'translate-x-4' : ''}`} />
              </button>
              <span className="text-sm text-ink-2">{t.sendSmsNotification ?? 'Send SMS notification to customers'}</span>
            </label>

            {/* Optional message textarea */}
            {sendSms && (
              <div className="mb-4">
                <label className="block text-xs font-medium text-muted mb-1.5">
                  {t.cancelMessageLabel ?? 'Message to customers (optional)'}
                </label>
                <textarea
                  value={cancelMessage}
                  onChange={(e) => setCancelMessage(e.target.value)}
                  placeholder={t.cancelMessagePlaceholder ?? 'Type a message to send to your customers via SMS...'}
                  rows={3}
                  className="w-full rounded-xl border border-line/15 px-3 py-2.5 text-sm text-ink-2 placeholder:text-faint focus:outline-none focus:ring-2 focus:ring-brand focus:border-brand resize-none"
                />
              </div>
            )}

            <div className="flex gap-2">
              <button
                onClick={() => { setCancelConfirmOpen(false); setCancelMessage(''); }}
                className="flex-1 py-2.5 rounded-xl border border-line/15 text-sm font-medium text-ink-2 hover:bg-line/[.04] active:bg-line/[.06] transition-colors"
              >
                {t.cancel ?? 'Cancel'}
              </button>
              <button
                onClick={cancelSelected}
                disabled={cancelling}
                className="flex-1 py-2.5 rounded-xl bg-danger hover:bg-danger/90 disabled:opacity-60 text-sm font-semibold text-white transition-colors active:scale-[0.98]"
              >
                {cancelling ? (t.loadingLabel ?? 'Processing...') : (t.yesCancel ?? 'Yes, cancel')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* New appointment modal */}
      {newApptModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setNewApptModal(false)} />
          <div
            className="relative w-full max-w-md bg-surface rounded-2xl shadow-xl overflow-y-auto max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-6 pt-5 pb-4 border-b border-line/10 flex items-center justify-between">
              <h3 className="text-base font-semibold text-ink">{t.newAppointment ?? 'New appointment'}</h3>
              <button onClick={() => setNewApptModal(false)} className="p-1.5 rounded-lg hover:bg-line/[.06] transition-colors">
                <svg className="w-4 h-4 text-faint" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="p-6 space-y-4">
              {/* Date + Time */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={apptLabelCls}>{t.date ?? 'Date'}</label>
                  <DatePicker
                    value={newApptForm.date}
                    onChange={(v) => setNewApptForm((f) => ({ ...f, date: v }))}
                    placeholder={t.date ?? 'Date'}
                  />
                </div>
                <div>
                  <label className={apptLabelCls}>{t.time ?? 'Time'}</label>
                  <input
                    type="time"
                    value={newApptForm.time}
                    onChange={(e) => setNewApptForm((f) => ({ ...f, time: e.target.value }))}
                    className={apptInputCls}
                  />
                </div>
              </div>

              {/* Customer name */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className={apptLabelCls.replace(' mb-1', '')}>{t.customerName ?? 'Customer name'}</label>
                  <span className="text-xs text-faint">{newApptForm.customerName.length}/30</span>
                </div>
                <input
                  className={apptInputCls}
                  value={newApptForm.customerName}
                  maxLength={30}
                  onChange={(e) => { if (e.target.value.length <= 30) setNewApptForm((f) => ({ ...f, customerName: e.target.value })); }}
                  placeholder="Ana Todorova"
                  autoFocus
                />
              </div>

              {/* Customer phone */}
              <div>
                <label className={apptLabelCls}>{t.customerPhone ?? 'Phone'}</label>
                <input
                  type="tel"
                  inputMode="numeric"
                  className={apptInputCls}
                  value={newApptForm.customerPhone}
                  onChange={(e) => {
                    const val = e.target.value.replace(/\D/g, '').slice(0, 9);
                    setNewApptForm((f) => ({ ...f, customerPhone: val }));
                  }}
                  placeholder="07XXXXXXX"
                />
                {newApptForm.customerPhone && !/^07\d{7}$/.test(newApptForm.customerPhone) && (
                  <p className="mt-1 text-xs text-faint">{t.phoneFormatHint}</p>
                )}
              </div>

              {/* Service */}
              <div>
                <label className={apptLabelCls}>{t.service ?? 'Service'}</label>
                <select
                  className={apptInputCls}
                  value={newApptForm.serviceId}
                  onChange={(e) => setNewApptForm((f) => ({ ...f, serviceId: e.target.value }))}
                >
                  <option value="">{t.selectService ?? '— Select service —'}</option>
                  {apptServices.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>

              {/* Staff — only when multiple active staff */}
              {staff.filter((s) => s.isActive).length > 1 && (
                <div>
                  <label className={apptLabelCls}>{t.staffMember ?? 'Staff member'}</label>
                  <select
                    className={apptInputCls}
                    value={newApptForm.staffId}
                    onChange={(e) => setNewApptForm((f) => ({ ...f, staffId: e.target.value }))}
                  >
                    <option value="">{t.anyStaff ?? '— Any available —'}</option>
                    {staff.filter((s) => s.isActive).map((s) => (
                      <option key={s.id} value={s.id}>{s.firstName} {s.lastName}</option>
                    ))}
                  </select>
                </div>
              )}

              {/* Notes */}
              <div>
                <label className={apptLabelCls}>{t.notes ?? 'Notes'} <span className="font-normal text-faint">({t.optional ?? 'optional'})</span></label>
                <textarea
                  className={`${apptInputCls} resize-none`}
                  rows={2}
                  value={newApptForm.notes}
                  onChange={(e) => setNewApptForm((f) => ({ ...f, notes: e.target.value }))}
                  placeholder={t.notesPlaceholder ?? 'Any notes for this appointment...'}
                />
              </div>
            </div>

            {/* Footer */}
            <div className="flex gap-2 px-6 pb-5">
              <button
                onClick={() => setNewApptModal(false)}
                className="flex-1 py-2.5 rounded-xl border border-line/15 text-sm font-medium text-ink-2 hover:bg-line/[.04] active:bg-line/[.06] transition-colors"
              >
                {t.cancel ?? 'Cancel'}
              </button>
              <button
                onClick={handleNewAppt}
                disabled={!canSaveAppt || newApptSubmitting}
                className="flex-1 py-2.5 rounded-xl bg-brand hover:bg-brand/90 disabled:opacity-40 text-sm font-semibold text-white transition-colors active:scale-[0.98]"
              >
                {newApptSubmitting ? (t.autoSaving ?? 'Saving...') : (t.save ?? 'Save')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Event detail popup */}
      {popupSlot && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <button
            aria-label="Close"
            onClick={() => setPopupSlot(null)}
            className="absolute inset-0 bg-black/40 backdrop-blur-sm"
          />
          <div className="relative w-full sm:max-w-sm bg-surface rounded-t-2xl sm:rounded-2xl shadow-2xl ring-1 ring-gray-100 overflow-hidden">
            {/* Color accent bar */}
            {(() => {
              const idx = popupSlot.staffColorIdx;
              const bar = idx >= 0 ? EVENT_BORDER[idx % EVENT_BORDER.length] : 'border-blue-500';
              return <div className={`h-1 w-full border-t-4 ${bar}`} />;
            })()}
            <div className="p-5">
              <div className="flex items-start justify-between gap-3 mb-4">
                <div className="flex items-center gap-3">
                  {popupSlot.staffPhotoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={popupSlot.staffPhotoUrl} alt={popupSlot.staffInitials} className="w-10 h-10 rounded-full object-cover ring-2 ring-white shadow" />
                  ) : (
                    <div className={`w-10 h-10 rounded-full flex items-center justify-center text-white text-sm font-bold ${
                      popupSlot.staffColorIdx >= 0 ? EVENT_AVATAR[popupSlot.staffColorIdx % EVENT_AVATAR.length] : 'bg-link/100'
                    }`}>{popupSlot.staffInitials}</div>
                  )}
                  <div>
                    <p className="text-base font-bold text-ink leading-tight">{popupSlot.title}</p>
                    {popupSlot.subtitle && <p className="text-sm text-muted mt-0.5">{popupSlot.subtitle}</p>}
                  </div>
                </div>
                <button onClick={() => setPopupSlot(null)} className="p-1.5 rounded-lg hover:bg-line/[.06] transition-colors shrink-0">
                  <svg className="w-4 h-4 text-faint" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              <div className="space-y-2 text-sm">
                <div className="flex items-center gap-2 text-muted">
                  <svg className="w-4 h-4 text-faint shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <span className="font-medium">{popupSlot.timeRange}</span>
                </div>
                <div className="flex items-center gap-2 text-muted">
                  <svg className="w-4 h-4 text-faint shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                  </svg>
                  <span>{popupSlot.origDate}</span>
                </div>
              </div>

              <div className="mt-4 flex gap-2">
                <button
                  onClick={() => { toggleSlotSelection(popupSlot.id); setPopupSlot(null); }}
                  className="flex-1 py-2 rounded-xl border border-danger/30 bg-danger/10 text-sm font-medium text-danger hover:bg-danger/10 transition-colors"
                >
                  {selectedSlots.has(popupSlot.id) ? (t.deselectForCancel ?? 'Deselect') : (t.selectForCancel ?? 'Select to cancel')}
                </button>
                <button
                  onClick={() => setPopupSlot(null)}
                  className="flex-1 py-2 rounded-xl border border-line/15 text-sm font-medium text-ink-2 hover:bg-line/[.04] transition-colors"
                >
                  {t.close ?? 'Close'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {toast && <Toast {...toast} onClose={() => setToast(null)} />}
    </div>
  );
}
