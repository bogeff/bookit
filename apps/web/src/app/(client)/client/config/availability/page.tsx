'use client';

import { useEffect, useRef, useState } from 'react';
import { useLanguage } from '@/contexts/LanguageContext';
import Toast, { ToastState } from '@/components/Toast';
import DatePicker from '@/components/DatePicker';

interface DayRow {
  key: string;
  isOpen: boolean;
  from: string;
  to: string;
}

interface Closure {
  id: string;
  date: string;    // start date YYYY-MM-DD
  endDate: string; // end date YYYY-MM-DD (same as date if single-day)
  reason: string;
}

const DAY_KEYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const;

const TIME_OPTIONS: string[] = [];
for (let h = 0; h < 24; h++) {
  for (let m = 0; m < 60; m += 30) {
    TIME_OPTIONS.push(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
  }
}
const DAY_OF_WEEK_MAP: Record<string, string> = {
  monday: 'MONDAY', tuesday: 'TUESDAY', wednesday: 'WEDNESDAY',
  thursday: 'THURSDAY', friday: 'FRIDAY', saturday: 'SATURDAY', sunday: 'SUNDAY',
};

const DEFAULT_HOURS: DayRow[] = [
  { key: 'monday',    isOpen: true,  from: '09:00', to: '18:00' },
  { key: 'tuesday',   isOpen: true,  from: '09:00', to: '18:00' },
  { key: 'wednesday', isOpen: true,  from: '09:00', to: '18:00' },
  { key: 'thursday',  isOpen: true,  from: '09:00', to: '18:00' },
  { key: 'friday',    isOpen: true,  from: '09:00', to: '18:00' },
  { key: 'saturday',  isOpen: true,  from: '10:00', to: '16:00' },
  { key: 'sunday',    isOpen: false, from: '09:00', to: '18:00' },
];

export default function AvailabilityPage() {
  const { t } = useLanguage();

  const [hours, setHours] = useState<DayRow[]>(DEFAULT_HOURS);
  const [closures, setClosures] = useState<Closure[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const addingClosureState = useState(false);
  const [addingClosure, setAddingClosure] = addingClosureState;
  const [newClosure, setNewClosure] = useState({ date: '', endDate: '', reason: '' });

  const hoursRef = useRef<DayRow[]>(DEFAULT_HOURS);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => { hoursRef.current = hours; }, [hours]);

  // ── Load data on mount ────────────────────────────────────────────────────
  useEffect(() => {
    Promise.all([
      fetch('/api/client/business/hours').then((r) => r.json()),
      fetch('/api/client/business/closures').then((r) => r.json()),
    ])
      .then(([hoursJson, closuresJson]) => {
        if (hoursJson.success && hoursJson.data.hours !== undefined) {
          const apiMap: Record<string, { openTime: string; closeTime: string }> = {};
          for (const h of hoursJson.data.hours as Array<{ dayOfWeek: string; openTime: string; closeTime: string }>) {
            apiMap[h.dayOfWeek.toLowerCase()] = { openTime: h.openTime, closeTime: h.closeTime };
          }
          const loaded = DEFAULT_HOURS.map((d) => {
            const api = apiMap[d.key];
            return api ? { ...d, isOpen: true, from: api.openTime, to: api.closeTime } : { ...d, isOpen: false };
          });
          setHours(loaded);
          hoursRef.current = loaded;
        }
        if (closuresJson.success) {
          setClosures(
            (closuresJson.data as Array<{ id: string; date: string; endDate: string | null; reason: string | null }>).map((c) => ({
              id: c.id,
              date: c.date.split('T')[0],
              endDate: c.endDate ? c.endDate.split('T')[0] : c.date.split('T')[0],
              reason: c.reason ?? '',
            }))
          );
        }
      })
      .catch(() => setToast({ message: t.saveFailed, type: 'error' }))
      .finally(() => setLoading(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function scheduleAutosave(nextHours: DayRow[]) {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => persistHours(nextHours), 800);
  }

  async function persistHours(currentHours: DayRow[]) {
    setSaving(true);
    setSaved(false);
    try {
      const res = await fetch('/api/client/business/hours', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hours: currentHours
            .filter((d) => d.isOpen)
            .map((d) => ({
              dayOfWeek: DAY_OF_WEEK_MAP[d.key],
              openTime: d.from,
              closeTime: d.to,
            })),
        }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error?.message ?? 'Save failed');
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch {
      setToast({ message: t.saveFailed, type: 'error' });
    } finally {
      setSaving(false);
    }
  }

  function updateDay(idx: number, patch: Partial<DayRow>) {
    setHours((h) => {
      const next = h.map((d, i) => (i === idx ? { ...d, ...patch } : d));
      hoursRef.current = next;
      scheduleAutosave(next);
      return next;
    });
  }

  function copyToAll(idx: number) {
    setHours((h) => {
      const src = h[idx];
      const next = h.map((d) => ({ ...d, isOpen: src.isOpen, from: src.from, to: src.to }));
      hoursRef.current = next;
      scheduleAutosave(next);
      return next;
    });
  }

  async function addClosure() {
    if (!newClosure.date) return;
    try {
      const body: Record<string, string> = { date: newClosure.date };
      if (newClosure.endDate && newClosure.endDate > newClosure.date) body.endDate = newClosure.endDate;
      if (newClosure.reason) body.reason = newClosure.reason;
      const res = await fetch('/api/client/business/closures', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error?.message ?? 'Failed');
      const raw = json.data as { id: string; date: string; endDate: string | null; reason: string | null };
      setClosures((prev) => [
        ...prev,
        {
          id: raw.id,
          date: raw.date.split('T')[0],
          endDate: raw.endDate ? raw.endDate.split('T')[0] : raw.date.split('T')[0],
          reason: raw.reason ?? '',
        },
      ]);
      setNewClosure({ date: '', endDate: '', reason: '' });
      setAddingClosure(false);
      setToast({ message: t.blockedPeriodAdded, type: 'success' });
    } catch {
      setToast({ message: t.blockedPeriodFailed, type: 'error' });
    }
  }

  async function removeClosure(id: string) {
    try {
      const res = await fetch(`/api/client/business/closures/${id}`, { method: 'DELETE' });
      const json = await res.json();
      if (!json.success) throw new Error();
      setClosures((prev) => prev.filter((c) => c.id !== id));
      setToast({ message: t.blockedPeriodRemoved, type: 'success' });
    } catch {
      setToast({ message: t.saveFailed, type: 'error' });
    }
  }

  const timeCls = 'rounded-lg border border-gray-200 px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#E80819]';
  const formInputCls = 'w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#E80819]';

  if (loading) {
    return (
      <div className="p-6 sm:p-8 max-w-3xl flex justify-center py-24">
        <svg className="w-6 h-6 animate-spin text-[#E80819]" fill="none" viewBox="0 0 24 24">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
        </svg>
      </div>
    );
  }

  return (
    <div className="p-6 sm:p-8 max-w-3xl">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{t.availability}</h1>
          <p className="mt-1 text-sm text-gray-500">{t.workingHours}</p>
        </div>
        {/* Autosave indicator */}
        <div className="h-6 flex items-center">
          {saving && (
            <span className="flex items-center gap-1.5 text-xs text-gray-400">
              <svg className="w-3.5 h-3.5 animate-spin" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
              </svg>
              {t.autoSaving}
            </span>
          )}
          {!saving && saved && (
            <span className="flex items-center gap-1.5 text-xs text-emerald-600">
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
              </svg>
              {t.autoSaved}
            </span>
          )}
        </div>
      </div>

      <div className="space-y-5">
        {/* Working hours — autosaved */}
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-100">
            <h2 className="text-sm font-semibold text-gray-900">{t.workingHours}</h2>
          </div>
          <div className="divide-y divide-gray-50">
            {hours.map((day, idx) => (
              <div key={day.key} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 sm:px-5 py-3 sm:py-3.5">
                <div className="flex items-center gap-3 shrink-0">
                  <button
                    onClick={() => updateDay(idx, { isOpen: !day.isOpen })}
                    className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full transition-colors duration-150 ${day.isOpen ? 'bg-[#E80819]' : 'bg-gray-200'}`}
                    aria-checked={day.isOpen}
                    role="switch"
                  >
                    <span className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-150 ${day.isOpen ? 'translate-x-4' : 'translate-x-0'}`} />
                  </button>
                  <span className={`w-20 sm:w-28 text-sm font-medium ${day.isOpen ? 'text-gray-900' : 'text-gray-400'}`}>
                    {t[day.key] ?? day.key}
                  </span>
                </div>
                {day.isOpen ? (
                  <div className="flex items-center gap-2 flex-wrap">
                    <select value={day.from} onChange={(e) => updateDay(idx, { from: e.target.value })} className={timeCls}>
                      {TIME_OPTIONS.map((opt) => <option key={opt} value={opt}>{opt}</option>)}
                    </select>
                    <span className="text-gray-400 text-sm">—</span>
                    <select value={day.to} onChange={(e) => updateDay(idx, { to: e.target.value })} className={timeCls}>
                      {TIME_OPTIONS.map((opt) => <option key={opt} value={opt}>{opt}</option>)}
                    </select>
                    {idx === 0 && (
                      <button onClick={() => copyToAll(0)} className="text-xs font-medium text-[#E80819] hover:text-[#E80819] whitespace-nowrap transition-colors">
                        {t.copyToAllDays}
                      </button>
                    )}
                  </div>
                ) : (
                  <span className="text-sm text-gray-400">{t.closedDay}</span>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* No working days warning */}
        {!loading && hours.every((d) => !d.isOpen) && (
          <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-5 py-4">
            <svg className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <div>
              <p className="text-sm font-semibold text-amber-800">{t.noWorkingDaysTitle}</p>
              <p className="text-xs text-amber-700 mt-0.5">{t.noWorkingDaysDesc}</p>
            </div>
          </div>
        )}

        {/* Blocked dates (closures) */}
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
            <div>
              <h2 className="text-sm font-semibold text-gray-900">{t.blockedPeriods}</h2>
              <p className="text-xs text-gray-400 mt-0.5">{t.defaultBlockMessage}</p>
            </div>
            <button onClick={() => setAddingClosure((o) => !o)} className="text-sm font-medium text-[#E80819] hover:text-[#E80819] transition-colors">
              + {t.addBlockedPeriod}
            </button>
          </div>

          {addingClosure && (
            <div className="px-5 py-4 bg-red-50/60 border-b border-red-100">
              <div className="grid grid-cols-2 gap-3 mb-3">
                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-xs font-medium text-gray-700 mb-1">{t.startDate}</label>
                  <DatePicker
                    value={newClosure.date}
                    onChange={(v) => setNewClosure((b) => ({ ...b, date: v, endDate: b.endDate && b.endDate < v ? v : b.endDate }))}
                    placeholder={t.startDate}
                  />
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-xs font-medium text-gray-700 mb-1">{t.endDate ?? 'End date'}</label>
                  <DatePicker
                    value={newClosure.endDate}
                    onChange={(v) => setNewClosure((b) => ({ ...b, endDate: v }))}
                    placeholder={t.endDate ?? 'End date'}
                    minDate={newClosure.date || undefined}
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-gray-700 mb-1">{t.blockMessage}</label>
                  <input value={newClosure.reason} onChange={(e) => setNewClosure((b) => ({ ...b, reason: e.target.value }))} placeholder={t.defaultBlockMessage} className={formInputCls} />
                </div>
              </div>
              <div className="flex gap-2">
                <button onClick={addClosure} disabled={!newClosure.date} className="rounded-lg bg-[#E80819] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#cc0614] disabled:opacity-50 transition-colors">{t.save}</button>
                <button onClick={() => { setAddingClosure(false); setNewClosure({ date: '', endDate: '', reason: '' }); }} className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 transition-colors">{t.cancel}</button>
              </div>
            </div>
          )}

          <div className="divide-y divide-gray-50">
            {closures.length === 0 ? (
              <p className="px-5 py-8 text-sm text-center text-gray-400">{t.noBlockedPeriods}</p>
            ) : (
              closures.map((c) => {
                const today = new Date().toISOString().split('T')[0];
                const isExpired = c.endDate < today;
                const isSingleDay = c.date === c.endDate;
                return (
                  <div key={c.id} className={`flex items-center justify-between px-5 py-3.5 gap-4 ${isExpired ? 'opacity-40' : ''}`}>
                    <div className="min-w-0">
                      <div className={`text-sm font-medium ${isExpired ? 'text-gray-500' : 'text-gray-900'}`}>
                        {isSingleDay ? c.date : `${c.date} → ${c.endDate}`}
                        {isExpired && (
                          <span className="ml-2 text-xs font-normal text-gray-400">({t.expired ?? 'expired'})</span>
                        )}
                      </div>
                      {c.reason && <div className="text-xs text-gray-500 mt-0.5 truncate">{c.reason}</div>}
                    </div>
                    <button onClick={() => removeClosure(c.id)} className="shrink-0 text-xs font-medium text-red-500 hover:text-red-700 transition-colors">
                      {t.remove}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {toast && <Toast {...toast} onClose={() => setToast(null)} />}
    </div>
  );
}
