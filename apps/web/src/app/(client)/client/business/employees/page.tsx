'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { ErrorState } from '@bookit/ui';
import { useLanguage } from '@/contexts/LanguageContext';
import Toast, { ToastState } from '@/components/Toast';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

interface Service {
  id: string;
  name: string;
}

interface Employee {
  id: string;
  firstName: string;
  lastName: string;
  phone: string;
  isActive: boolean;
  showOnPublicProfile: boolean;
  photoUrl?: string;
  color: string;
  serviceIds: string[];
  bookingCount: number;
}

interface EditForm {
  firstName: string;
  lastName: string;
  phone: string;
  isActive: boolean;
  showOnPublicProfile: boolean;
  serviceIds: string[];
  photoPreview: string;
  photoUrl: string;
}

const COLORS = ['bg-purple-500', 'bg-ok/100', 'bg-orange-500', 'bg-rose-500', 'bg-cyan-500'];

function makeInitials(first: string, last: string) {
  return `${first.charAt(0)}${last.charAt(0)}`.toUpperCase();
}

function colorForIndex(i: number) {
  return COLORS[i % COLORS.length];
}

const EMPTY_FORM: EditForm = {
  firstName: '', lastName: '', phone: '', isActive: true, showOnPublicProfile: true,
  serviceIds: [], photoPreview: '', photoUrl: '',
};

export default function EmployeesPage() {
  const { t } = useLanguage();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  // A failed load must be distinguishable from an empty one. → IMP-41
  const [loadError, setLoadError] = useState(false);

  // editingEmp: id='' = adding new, id=<uuid> = editing
  const [editingEmp, setEditingEmp] = useState<Employee | null>(null);
  const [editForm, setEditForm] = useState<EditForm>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const photoRef = useRef<HTMLInputElement>(null);

  const loadAll = useCallback(() => {
    setLoading(true);
    setLoadError(false);
    return Promise.all([
      fetch('/api/client/staff').then((r) => r.json()),
      fetch('/api/client/services').then((r) => r.json()),
    ])
      .then(([staffJson, svcJson]) => {
        if (staffJson.success) {
          const mapped: Employee[] = (staffJson.data as Array<Record<string, unknown>>).map((s, i) => ({
            id: s.id as string,
            firstName: s.firstName as string,
            lastName: s.lastName as string,
            phone: (s.phone as string) ?? '',
            isActive: s.isActive as boolean,
            showOnPublicProfile: (s.showOnPublicProfile as boolean) ?? true,
            photoUrl: s.photoUrl as string | undefined,
            color: colorForIndex(i),
            serviceIds: ((s.staffServices as Array<{ serviceId: string }>) ?? []).map((ss) => ss.serviceId),
            bookingCount: ((s._count as { bookings?: number }) ?? {}).bookings ?? 0,
          }));
          setEmployees(mapped);
        }
        if (svcJson.success) {
          setServices((svcJson.data as Array<{ id: string; name: string }>).map((s) => ({ id: s.id, name: s.name })));
        }
      })
      .catch(() => setLoadError(true))
      .finally(() => setLoading(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { void loadAll(); }, [loadAll]);

  function openAdd() {
    setEditingEmp({ id: '', firstName: '', lastName: '', phone: '', isActive: true, showOnPublicProfile: true, color: colorForIndex(employees.length), serviceIds: [], bookingCount: 0 });
    setEditForm(EMPTY_FORM);
  }

  function openEdit(emp: Employee) {
    setEditingEmp(emp);
    setEditForm({
      firstName: emp.firstName,
      lastName: emp.lastName,
      phone: emp.phone,
      isActive: emp.isActive,
      showOnPublicProfile: emp.showOnPublicProfile,
      serviceIds: emp.serviceIds,
      photoPreview: emp.photoUrl ?? '',
      photoUrl: emp.photoUrl ?? '',
    });
  }

  function closeEdit() { setEditingEmp(null); }

  async function handlePhotoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setToast({ message: t.logoTooBig, type: 'error' });
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => setEditForm((f) => ({ ...f, photoPreview: ev.target?.result as string }));
    reader.readAsDataURL(file);

    try {
      const fd = new FormData();
      fd.append('logo', file);
      const res = await fetch(`${API_URL}/api/v1/public/upload/logo`, { method: 'POST', body: fd });
      const json = await res.json();
      if (!json.success) throw new Error();
      setEditForm((f) => ({ ...f, photoUrl: json.data.url, photoPreview: json.data.url }));
    } catch {
      setToast({ message: t.logoUploadFailed, type: 'error' });
    }
    e.target.value = '';
  }

  function toggleService(serviceId: string) {
    setEditForm((f) => ({
      ...f,
      serviceIds: f.serviceIds.includes(serviceId)
        ? f.serviceIds.filter((id) => id !== serviceId)
        : [...f.serviceIds, serviceId],
    }));
  }

  async function handleSaveEmployee() {
    if (!editingEmp) return;
    setSaving(true);
    const isNew = editingEmp.id === '';
    try {
      const url = isNew ? '/api/client/staff' : `/api/client/staff/${editingEmp.id}`;
      const method = isNew ? 'POST' : 'PATCH';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          firstName: editForm.firstName,
          lastName: editForm.lastName,
          phone: editForm.phone,
          isActive: editForm.isActive,
          showOnPublicProfile: editForm.showOnPublicProfile,
          serviceIds: editForm.serviceIds,
          ...(editForm.photoUrl ? { photoUrl: editForm.photoUrl } : {}),
        }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error?.message ?? 'Save failed');

      if (isNew) {
        const newEmp: Employee = {
          id: (json.data.id ?? json.data.staffId ?? '') as string,
          firstName: editForm.firstName,
          lastName: editForm.lastName,
          phone: editForm.phone,
          isActive: editForm.isActive,
          showOnPublicProfile: editForm.showOnPublicProfile,
          photoUrl: editForm.photoUrl || undefined,
          color: colorForIndex(employees.length),
          serviceIds: editForm.serviceIds,
          bookingCount: 0,
        };
        setEmployees((prev) => [...prev, newEmp]);
      } else {
        setEmployees((prev) =>
          prev.map((emp) =>
            emp.id === editingEmp.id
              ? { ...emp, firstName: editForm.firstName, lastName: editForm.lastName, phone: editForm.phone, isActive: editForm.isActive, showOnPublicProfile: editForm.showOnPublicProfile, photoUrl: editForm.photoUrl || undefined, serviceIds: editForm.serviceIds }
              : emp
          )
        );
      }
      setToast({ message: t.employeeSaved, type: 'success' });
      closeEdit();
    } catch {
      setToast({ message: t.employeeSaveFailed, type: 'error' });
    } finally {
      setSaving(false);
    }
  }

  const inputCls =
    'w-full rounded-lg border border-line/15 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand transition-colors';

  const isNew = editingEmp?.id === '';

  const EmployeeCard = ({ emp }: { emp: Employee }) => (
    <div
      onDoubleClick={() => openEdit(emp)}
      className="group relative bg-surface rounded-xl border border-line/15 p-5 flex items-center gap-4 hover:shadow-sm transition-shadow cursor-default"
    >
      <div className="w-12 h-12 rounded-full shrink-0 overflow-hidden">
        {emp.photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={emp.photoUrl} alt={emp.firstName} className="w-full h-full object-cover" />
        ) : (
          <div className={`w-full h-full ${emp.color} flex items-center justify-center text-white font-semibold text-sm`}>
            {makeInitials(emp.firstName, emp.lastName)}
          </div>
        )}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <p className="text-sm font-semibold text-ink truncate">{emp.firstName} {emp.lastName}</p>
          <span className={`shrink-0 inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${emp.isActive ? 'bg-ok/10 text-ok' : 'bg-line/[.06] text-muted'}`}>
            {emp.isActive ? t.active : t.inactive}
          </span>
          {emp.bookingCount > 0 && (
            <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-link/10 text-link" title="Total non-cancelled appointments">
              <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
              {emp.bookingCount}
            </span>
          )}
          {!emp.showOnPublicProfile && (
            <span className="shrink-0 inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-line/[.06] text-muted">
              🔒 {t.private}
            </span>
          )}
        </div>
        <p className="text-xs text-faint mt-0.5">{emp.phone || '—'}</p>
        {emp.serviceIds.length > 0 && (
          <p className="text-xs text-accent mt-0.5 truncate">
            {emp.serviceIds.length === 1
              ? services.find((s) => s.id === emp.serviceIds[0])?.name ?? ''
              : `${emp.serviceIds.length} ${t.services?.toLowerCase() ?? 'services'}`}
          </p>
        )}
      </div>
      <button
        onClick={(e) => { e.stopPropagation(); openEdit(emp); }}
        className="absolute top-3 right-3 p-1.5 rounded-lg text-faint hover:text-ink-2 hover:bg-line/[.06] transition-colors"
        title={t.editEmployee}
      >
        <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
          <circle cx="12" cy="5" r="1.5" /><circle cx="12" cy="12" r="1.5" /><circle cx="12" cy="19" r="1.5" />
        </svg>
      </button>
    </div>
  );

  return (
    <div className="p-6 sm:p-8 max-w-4xl">
      {/* Add employee button */}
      <div className="flex justify-end mb-6">
        <button
          onClick={openAdd}
          className="flex items-center gap-2 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand/90 active:bg-brand/90 transition-colors"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          {t.addEmployee}
        </button>
      </div>

      {loadError ? (
        <div className="rounded-xl border border-line/15 bg-surface">
          <ErrorState
            title={t.couldNotLoadEmployees ?? 'Could not load employees'}
            description={t.couldNotLoadDesc ?? 'The list could not be reached. That is not the same as having no employees.'}
            onRetry={() => { void loadAll(); }}
            retryLabel={t.retry ?? 'Try again'}
          />
        </div>
      ) : loading ? (
        <div className="flex justify-center py-16">
          <svg className="w-6 h-6 animate-spin text-accent" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
          </svg>
        </div>
      ) : employees.length === 0 ? (
        <div className="bg-surface rounded-xl border border-line/15 flex flex-col items-center justify-center py-16 text-center">
          <div className="w-14 h-14 rounded-full bg-line/[.06] flex items-center justify-center mb-4">
            <svg className="w-7 h-7 text-faint" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
          </div>
          <p className="text-sm text-muted">{t.noEmployeesYet}</p>
        </div>
      ) : (
        <>
          {employees.every((e) => !e.isActive) && (
            <div className="flex items-start gap-3 rounded-xl border border-warn/30 bg-warn/10 px-5 py-4 mb-4">
              <svg className="w-5 h-5 text-warn-dot shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <div>
                <p className="text-sm font-semibold text-warn">{t.allEmployeesInactiveTitle}</p>
                <p className="text-xs text-warn mt-0.5">{t.allEmployeesInactiveDesc}</p>
              </div>
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {employees.map((emp) => <EmployeeCard key={emp.id} emp={emp} />)}
          </div>
        </>
      )}

      {/* Add / Edit Employee Modal */}
      {editingEmp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={closeEdit}>
          <div className="bg-surface rounded-2xl shadow-2xl w-full max-w-sm p-6 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-bold text-ink">{isNew ? t.addEmployee : t.editEmployee}</h2>
              <button onClick={closeEdit} className="p-1.5 rounded-lg hover:bg-line/[.06] transition-colors">
                <svg className="w-5 h-5 text-faint" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Photo upload */}
            <div className="flex flex-col items-center mb-6">
              <div className="relative cursor-pointer group" onClick={() => photoRef.current?.click()}>
                <div className="w-20 h-20 rounded-full overflow-hidden">
                  {editForm.photoPreview ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={editForm.photoPreview} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <div className={`w-full h-full ${editingEmp.color || colorForIndex(employees.length)} flex items-center justify-center text-white font-bold text-2xl`}>
                      {editForm.firstName || editForm.lastName
                        ? makeInitials(editForm.firstName || '?', editForm.lastName || '?')
                        : <svg className="w-8 h-8 opacity-70" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>}
                    </div>
                  )}
                </div>
                <div className="absolute inset-0 rounded-full bg-black/35 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                  <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
                  </svg>
                </div>
              </div>
              <button type="button" onClick={() => photoRef.current?.click()} className="mt-2 text-xs font-medium text-accent hover:text-accent transition-colors">
                {t.uploadPhoto}
              </button>
              <input ref={photoRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={handlePhotoChange} />
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-ink-2 mb-1">{t.firstName}</label>
                  <input className={inputCls} value={editForm.firstName} onChange={(e) => setEditForm((f) => ({ ...f, firstName: e.target.value }))} autoFocus={isNew} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-ink-2 mb-1">{t.lastName}</label>
                  <input className={inputCls} value={editForm.lastName} onChange={(e) => setEditForm((f) => ({ ...f, lastName: e.target.value }))} />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-ink-2 mb-1">{t.phone}</label>
                <input
                  type="tel"
                  inputMode="numeric"
                  className={inputCls}
                  value={editForm.phone}
                  onChange={(e) => {
                    const val = e.target.value.replace(/\D/g, '').slice(0, 9);
                    setEditForm((f) => ({ ...f, phone: val }));
                  }}
                  placeholder="07XXXXXXX"
                />
                {editForm.phone && !/^07\d{7}$/.test(editForm.phone) && (
                  <p className="mt-1 text-xs text-faint">{t.phoneFormatHint}</p>
                )}
              </div>

              {/* Assigned services */}
              {services.length > 0 && (
                <div>
                  <label className="block text-xs font-medium text-ink-2 mb-2">{t.assignedServices}</label>
                  <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                    {services.map((svc) => (
                      <label key={svc.id} className="flex items-center gap-2.5 cursor-pointer group">
                        <input
                          type="checkbox"
                          checked={editForm.serviceIds.includes(svc.id)}
                          onChange={() => toggleService(svc.id)}
                          className="w-4 h-4 rounded border-line/25 text-accent focus:ring-brand"
                        />
                        <span className="text-sm text-ink-2 group-hover:text-ink">{svc.name}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {/* Toggles */}
              <div className="flex items-center justify-between py-1">
                <span className="text-sm font-medium text-ink-2">{t.active}</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={editForm.isActive}
                  onClick={() => setEditForm((f) => ({ ...f, isActive: !f.isActive }))}
                  className={`relative inline-flex h-5 w-9 cursor-pointer rounded-full transition-colors duration-150 ${editForm.isActive ? 'bg-brand' : 'bg-line/10'}`}
                >
                  <span className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-surface shadow-sm transition-transform duration-150 ${editForm.isActive ? 'translate-x-4' : 'translate-x-0'}`} />
                </button>
              </div>
              <div className="flex items-center justify-between py-1">
                <span className="text-sm font-medium text-ink-2">{t.showOnPublicProfile}</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={editForm.showOnPublicProfile}
                  onClick={() => setEditForm((f) => ({ ...f, showOnPublicProfile: !f.showOnPublicProfile }))}
                  className={`relative inline-flex h-5 w-9 cursor-pointer rounded-full transition-colors duration-150 ${editForm.showOnPublicProfile ? 'bg-brand' : 'bg-line/10'}`}
                >
                  <span className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-surface shadow-sm transition-transform duration-150 ${editForm.showOnPublicProfile ? 'translate-x-4' : 'translate-x-0'}`} />
                </button>
              </div>
            </div>

            <div className="flex gap-2 mt-5">
              <button
                onClick={handleSaveEmployee}
                disabled={saving || !editForm.firstName.trim() || !editForm.lastName.trim()}
                className="flex-1 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand/90 disabled:opacity-60 transition-colors"
              >
                {saving ? '...' : t.save}
              </button>
              <button onClick={closeEdit} className="flex-1 rounded-lg border border-line/15 px-4 py-2 text-sm font-medium text-ink-2 hover:bg-line/[.04] transition-colors">
                {t.cancel}
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && <Toast {...toast} onClose={() => setToast(null)} />}
    </div>
  );
}
