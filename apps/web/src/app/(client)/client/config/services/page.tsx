'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { ErrorState } from '@bookit/ui';
import { useLanguage } from '@/contexts/LanguageContext';
import Toast, { ToastState } from '@/components/Toast';

interface StaffOption {
  id: string;
  firstName: string;
  lastName: string;
}

interface Service {
  id: string;
  name: string;
  description: string | null;
  price: number;
  durationMinutes: number;
  customSlots: string[] | null;
  noShowDeposit: boolean;
  depositType: 'fixed' | 'percentage' | null;
  depositValue: number | null;
  isActive: boolean;
  staffServices?: Array<{ staff: StaffOption }>;
}

const emptyForm = {
  name: '', description: '', price: '',
  noShowDeposit: false, depositType: 'percentage' as 'fixed' | 'percentage', depositValue: '',
  pricingEnabled: true,
  durationMode: 'slots' as 'slots' | 'custom',
  durationMinutes: '',
  customSlots: [] as string[],
};

export default function ServicesConfigPage() {
  const { t } = useLanguage();

  const [services, setServices] = useState<Service[]>([]);
  const [staffOptions, setStaffOptions] = useState<StaffOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [modalStep, setModalStep] = useState(1);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [selectedStaffIds, setSelectedStaffIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  // Delete confirm state
  const [deleteTarget, setDeleteTarget] = useState<Service | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Rich text editor for description
  const richDescRef = useRef<HTMLDivElement>(null);
  const [richDescCount, setRichDescCount] = useState(0);

  // Drag-and-drop state
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  // Sync rich editor content when modal opens (pre-fill for edits) or closes (clear)
  useEffect(() => {
    if (modalOpen && modalStep === 1) {
      // Give the DOM one tick to render the contenteditable before writing to it
      setTimeout(() => {
        if (richDescRef.current) {
          richDescRef.current.innerHTML = form.description;
          setRichDescCount(richDescRef.current.textContent?.length ?? 0);
        }
      }, 0);
    }
    if (!modalOpen && richDescRef.current) {
      richDescRef.current.innerHTML = '';
      setRichDescCount(0);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modalOpen, editId]);

  // Toggle active/inactive
  async function toggleActive(s: Service) {
    const next = !s.isActive;
    setServices((prev) => prev.map((x) => x.id === s.id ? { ...x, isActive: next } : x));
    try {
      const res = await fetch(`/api/client/services/${s.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: next }),
      });
      const json = await res.json();
      if (!json.success) throw new Error();
    } catch {
      setServices((prev) => prev.map((x) => x.id === s.id ? { ...x, isActive: s.isActive } : x));
      setToast({ message: t.saveFailed, type: 'error' });
    }
  }

  const loadAll = useCallback(() => {
    setLoading(true);
    setLoadError(false);
    return Promise.all([
      fetch('/api/client/services').then((r) => r.json()),
      fetch('/api/client/staff').then((r) => r.json()),
    ])
      .then(([svcJson, staffJson]) => {
        if (svcJson.success) setServices(svcJson.data ?? []);
        if (staffJson.success) {
          setStaffOptions(
            (staffJson.data as Array<Record<string, unknown>>)
              .filter((s) => s.isActive)
              .map((s) => ({ id: s.id as string, firstName: s.firstName as string, lastName: s.lastName as string }))
          );
        }
      })
      // Swallowing this rendered "no services" for an unreachable API. → IMP-41
      .catch(() => setLoadError(true))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { void loadAll(); }, [loadAll]);

  function openAdd() {
    setEditId(null);
    setForm(emptyForm);
    setSelectedStaffIds(staffOptions.map((s) => s.id));
    setModalStep(1);
    setModalOpen(true);
  }

  function openEdit(s: Service) {
    setEditId(s.id);
    const hasCustomSlots = s.customSlots && s.customSlots.length > 0;
    setForm({
      name: s.name,
      description: s.description ?? '',
      price: String(s.price),
      noShowDeposit: s.noShowDeposit,
      depositType: s.depositType ?? 'percentage',
      depositValue: s.depositValue != null ? String(s.depositValue) : '',
      pricingEnabled: s.price > 0,
      durationMode: hasCustomSlots ? 'custom' : 'slots',
      durationMinutes: s.durationMinutes > 0 ? String(s.durationMinutes) : '',
      customSlots: s.customSlots ?? [],
    });
    setSelectedStaffIds((s.staffServices ?? []).map((ss) => ss.staff.id));
    setModalStep(1);
    setModalOpen(true);
  }

  function toggleStaff(id: string) {
    setSelectedStaffIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function closeModal() {
    setModalOpen(false);
    setEditId(null);
    setForm(emptyForm);
    setModalStep(1);
  }

  function canProceedStep1() {
    return form.name.trim().length > 0;
  }

  function canProceedStep2() {
    if (form.pricingEnabled && !form.price) return false;
    if (form.noShowDeposit && !form.depositValue) return false;
    return true;
  }

  async function handleSave() {
    if (!canProceedStep1() || !canProceedStep2()) return;
    const effectivePrice = form.pricingEnabled ? Number(form.price) : 0;
    const body = {
      name: form.name.trim(),
      description: form.description.trim() || undefined,
      price: effectivePrice,
      durationMinutes: form.durationMode === 'slots' && form.durationMinutes ? Number(form.durationMinutes) : 0,
      customSlots: form.durationMode === 'custom' && form.customSlots.length > 0
        ? form.customSlots.filter((s) => s.trim())
        : null,
      staffIds: selectedStaffIds,
      noShowDeposit: form.noShowDeposit,
      depositType: form.noShowDeposit ? (form.pricingEnabled ? form.depositType : 'fixed') : null,
      depositValue: form.noShowDeposit && form.depositValue ? Number(form.depositValue) : null,
    };
    setSubmitting(true);
    try {
      if (editId) {
        const res = await fetch(`/api/client/services/${editId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        const json = await res.json();
        if (!json.success) throw new Error();
        // Update staffServices in local state so warning badges stay accurate
        const newStaffServices = staffOptions
          .filter((s) => selectedStaffIds.includes(s.id))
          .map((s) => ({ staff: s }));
        setServices((prev) => prev.map((s) =>
          s.id === editId
            ? { ...s, name: body.name, description: body.description ?? null, price: body.price, durationMinutes: body.durationMinutes, customSlots: body.customSlots ?? null, noShowDeposit: body.noShowDeposit, depositType: body.depositType as 'fixed' | 'percentage' | null, depositValue: body.depositValue, staffServices: newStaffServices }
            : s
        ));
      } else {
        const res = await fetch('/api/client/services', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        const json = await res.json();
        if (!json.success) throw new Error();
        setServices((prev) => [...prev, json.data]);
      }
      closeModal();
      setToast({ message: t.serviceSaved, type: 'success' });
    } catch {
      setToast({ message: t.serviceSaveFailed, type: 'error' });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/client/services/${deleteTarget.id}`, { method: 'DELETE' });
      const json = await res.json();
      if (!json.success) throw new Error();
      setServices((prev) => prev.filter((s) => s.id !== deleteTarget.id));
      setDeleteTarget(null);
      setToast({ message: t.serviceDeleted, type: 'success' });
    } catch {
      setToast({ message: t.serviceDeleteFailed, type: 'error' });
    } finally {
      setDeleting(false);
    }
  }

  function handleDragStart(e: React.DragEvent, index: number) {
    setDragIndex(index);
    e.dataTransfer.effectAllowed = 'move';
  }

  function handleDragOver(e: React.DragEvent, index: number) {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragIndex === null || dragIndex === index) return;
    const updated = [...services];
    const [removed] = updated.splice(dragIndex, 1);
    updated.splice(index, 0, removed);
    setServices(updated);
    setDragIndex(index);
  }

  async function handleDragEnd() {
    setDragIndex(null);
    try {
      await fetch('/api/client/services/reorder', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: services.map((s) => s.id) }),
      });
    } catch { /* non-fatal */ }
  }

  function applyDescFormat(cmd: 'bold' | 'italic' | 'underline') {
    document.execCommand(cmd, false);
    richDescRef.current?.focus();
  }

  const inputCls =
    'w-full rounded-lg border border-line/15 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand transition-colors';
  const labelCls = 'block text-xs font-medium text-ink-2 mb-1';

  if (loadError) {
    return (
      <div className="p-4 sm:p-8">
        <div className="rounded-xl border border-line/15 bg-surface">
          <ErrorState
            title={t.couldNotLoadServices ?? 'Could not load services'}
            description={t.couldNotLoadDesc ?? 'It could not be reached. That is not the same as there being nothing here.'}
            onRetry={() => { void loadAll(); }}
            retryLabel={t.retry ?? 'Try again'}
          />
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="p-6 sm:p-8 max-w-4xl flex justify-center py-24">
        <svg className="w-6 h-6 animate-spin text-accent" fill="none" viewBox="0 0 24 24">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
        </svg>
      </div>
    );
  }

  // Step indicator
  const steps = [
    t.serviceStepDetails ?? 'Details',
    t.serviceStepPricing ?? 'Pricing',
    t.serviceStepDuration ?? 'Duration',
  ];

  return (
    <div className="p-6 sm:p-8 max-w-4xl">
      {/* Add service button */}
      <div className="flex justify-end mb-6">
        <button
          onClick={openAdd}
          className="flex items-center gap-2 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand/90 active:bg-brand/80 transition-colors"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          {t.addService}
        </button>
      </div>

      {/* Services grid */}
      {services.length === 0 ? (
        <div className="bg-surface rounded-xl border border-line/15 flex flex-col items-center justify-center py-16 text-center">
          <div className="w-14 h-14 rounded-full bg-line/[.06] flex items-center justify-center mb-4">
            <svg className="w-7 h-7 text-faint" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
            </svg>
          </div>
          <p className="text-sm text-muted">{t.noServicesYet}</p>
        </div>
      ) : (
        <>
          <p className="text-xs text-faint mb-3 flex items-center gap-1.5">
            <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24">
              <path d="M8 6a2 2 0 110-4 2 2 0 010 4zm0 8a2 2 0 110-4 2 2 0 010 4zm0 8a2 2 0 110-4 2 2 0 010 4zm8-16a2 2 0 110-4 2 2 0 010 4zm0 8a2 2 0 110-4 2 2 0 010 4zm0 8a2 2 0 110-4 2 2 0 010 4z"/>
            </svg>
            {t.dragToReorder ?? 'Drag to reorder'}
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            {services.map((s, index) => (
              <div
                key={s.id}
                draggable
                onDoubleClick={() => openEdit(s)}
                onDragStart={(e) => handleDragStart(e, index)}
                onDragOver={(e) => handleDragOver(e, index)}
                onDragEnd={handleDragEnd}
                className={`relative bg-surface rounded-xl border transition-all select-none ${
                  dragIndex === index
                    ? 'opacity-50 shadow-lg border-danger/30 scale-[0.98]'
                    : 'border-line/15 hover:shadow-sm cursor-grab active:cursor-grabbing'
                } ${!s.isActive ? 'opacity-60' : ''}`}
              >
                {/* Bin icon — absolute top-right */}
                <button
                  onClick={(e) => { e.stopPropagation(); setDeleteTarget(s); }}
                  title={t.delete}
                  className="absolute top-3 right-3 p-1.5 rounded-lg text-ghost hover:text-danger hover:bg-danger/10 transition-colors z-10"
                >
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                  </svg>
                </button>
                <div className="p-5">
                  {/* No-staff-assigned warning */}
                  {s.isActive && (s.staffServices ?? []).length === 0 && (
                    <div className="flex items-center gap-2 mb-3 rounded-lg bg-warn/10 border border-warn/30 px-3 py-2 text-xs font-medium text-warn">
                      <svg className="w-3.5 h-3.5 shrink-0 text-warn-dot" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                      {t.noStaffAssigned}
                    </div>
                  )}
                  <div className="flex items-start gap-2 pr-8">
                    <svg className="w-4 h-4 text-ghost mt-0.5 shrink-0" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M8 6a2 2 0 110-4 2 2 0 010 4zm0 8a2 2 0 110-4 2 2 0 010 4zm0 8a2 2 0 110-4 2 2 0 010 4zm8-16a2 2 0 110-4 2 2 0 010 4zm0 8a2 2 0 110-4 2 2 0 010 4zm0 8a2 2 0 110-4 2 2 0 010 4z"/>
                    </svg>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-semibold text-ink truncate">{s.name}</h3>
                      {s.description && (
                        <p className="text-xs text-muted mt-1 line-clamp-2" dangerouslySetInnerHTML={{ __html: s.description }} />
                      )}
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    {s.price > 0 ? (
                      <span className="inline-flex items-center rounded-full bg-danger/10 px-2.5 py-1 text-xs font-semibold text-accent">
                        {s.price.toLocaleString()} {t.currency}
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-full bg-line/[.06] px-2.5 py-1 text-xs font-medium text-muted">
                        {t.pricingOnRequest ?? 'On request'}
                      </span>
                    )}
                    {s.durationMinutes > 0 && (
                      <span className="inline-flex items-center rounded-full bg-line/[.06] px-2.5 py-1 text-xs font-medium text-muted">
                        {s.durationMinutes} min
                      </span>
                    )}
                    {s.customSlots && s.customSlots.length > 0 && (
                      <span className="inline-flex items-center rounded-full bg-link/10 px-2.5 py-1 text-xs font-medium text-link">
                        {s.customSlots.length}× {t.serviceDurationOff ?? 'Custom slots'}
                      </span>
                    )}
                    {s.noShowDeposit && s.depositValue != null && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-warn/10 border border-warn/30 px-2.5 py-1 text-xs font-medium text-warn">
                        🔒 {s.depositType === 'percentage' && s.price > 0
                          ? `${Math.round(s.price * s.depositValue / 100).toLocaleString()} ${t.currency}`
                          : `${Number(s.depositValue).toLocaleString()} ${t.currency}`}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center justify-between px-5 py-3 border-t border-line/[.06]">
                  <div className="flex items-center gap-3">
                    {!s.isActive && (
                      <>
                        <span className="text-xs font-medium text-faint italic">{t.serviceInactive ?? 'Inactive'}</span>
                        <span className="text-gray-200 text-sm">|</span>
                      </>
                    )}
                    <button
                      onClick={() => openEdit(s)}
                      className="text-xs font-medium text-accent hover:text-link transition-colors"
                    >
                      {t.editService}
                    </button>
                  </div>
                  {/* Active / inactive toggle — bottom right */}
                  <button
                    onClick={(e) => { e.stopPropagation(); toggleActive(s); }}
                    title={s.isActive ? (t.serviceActive ?? 'Active') : (t.serviceInactive ?? 'Inactive')}
                    className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full transition-colors duration-150 ${s.isActive ? 'bg-brand' : 'bg-line/10'}`}
                    aria-checked={s.isActive}
                    role="switch"
                  >
                    <span className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-surface shadow-sm transition-transform duration-150 ${s.isActive ? 'translate-x-4' : 'translate-x-0'}`} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Add / Edit multi-step modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={closeModal} />
          <div className="relative w-full max-w-md bg-surface rounded-2xl shadow-xl" onClick={(e) => e.stopPropagation()}>
            {/* Step indicator */}
            <div className="px-6 pt-5 pb-4 border-b border-line/10">
              <div className="flex items-center justify-between mb-1">
                <h3 className="text-base font-semibold text-ink">
                  {editId ? t.editService : t.addService}
                </h3>
                <button onClick={closeModal} className="p-1.5 rounded-lg hover:bg-line/[.06] transition-colors">
                  <svg className="w-4 h-4 text-faint" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
              <div className="flex items-center gap-1 mt-3">
                {steps.map((label, i) => (
                  <div key={i} className="flex items-center gap-1 flex-1">
                    <div className={`flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold transition-colors ${
                      i + 1 < modalStep ? 'bg-brand text-white' :
                      i + 1 === modalStep ? 'bg-brand text-white ring-2 ring-red-200' :
                      'bg-line/[.06] text-faint'
                    }`}>
                      {i + 1 < modalStep ? (
                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                        </svg>
                      ) : i + 1}
                    </div>
                    <span className={`text-xs truncate ${i + 1 === modalStep ? 'text-accent font-medium' : 'text-faint'}`}>
                      {label}
                    </span>
                    {i < steps.length - 1 && <div className="flex-1 h-px bg-line/10 mx-1" />}
                  </div>
                ))}
              </div>
            </div>

            <div className="p-6">
              {/* ── Step 1: Details ── */}
              {modalStep === 1 && (
                <div className="space-y-4">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-medium text-ink-2">{t.serviceTitle}</label>
                      <span className="text-xs text-faint">{form.name.length}/50</span>
                    </div>
                    <input
                      className={inputCls}
                      value={form.name}
                      onChange={(e) => { if (e.target.value.length <= 50) setForm((f) => ({ ...f, name: e.target.value })); }}
                      maxLength={50}
                      placeholder="Машко шишање"
                      autoFocus
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-medium text-ink-2">{t.serviceDescription}</label>
                      <span className={`text-xs ${richDescCount >= 250 ? 'text-danger font-medium' : richDescCount > 220 ? 'text-warn-dot' : 'text-faint'}`}>
                        {richDescCount}/250
                      </span>
                    </div>
                    {/* Formatting toolbar */}
                    <div className="flex items-center gap-0.5 px-2 py-1 bg-well rounded-t-lg border border-line/15 border-b-gray-100">
                      <button type="button" onMouseDown={(e) => { e.preventDefault(); applyDescFormat('bold'); }}
                        className="px-2 py-0.5 text-xs font-bold text-muted hover:bg-line/10 rounded transition-colors select-none">B</button>
                      <button type="button" onMouseDown={(e) => { e.preventDefault(); applyDescFormat('italic'); }}
                        className="px-2 py-0.5 text-xs italic text-muted hover:bg-line/10 rounded transition-colors select-none">I</button>
                      <button type="button" onMouseDown={(e) => { e.preventDefault(); applyDescFormat('underline'); }}
                        className="px-2 py-0.5 text-xs underline text-muted hover:bg-line/10 rounded transition-colors select-none">U</button>
                    </div>
                    <div className="relative">
                      <div
                        ref={richDescRef}
                        contentEditable
                        suppressContentEditableWarning
                        onInput={() => {
                          const el = richDescRef.current;
                          if (!el) return;
                          setRichDescCount(el.textContent?.length ?? 0);
                          setForm((f) => ({ ...f, description: el.innerHTML }));
                        }}
                        onKeyDown={(e) => {
                          const el = richDescRef.current;
                          if (!el) return;
                          const isAllowed = e.key === 'Backspace' || e.key === 'Delete' || e.key.startsWith('Arrow') || e.metaKey || e.ctrlKey;
                          if ((el.textContent?.length ?? 0) >= 250 && !isAllowed) e.preventDefault();
                        }}
                        className="w-full min-h-[76px] rounded-b-lg border border-t-0 border-line/15 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand focus:border-transparent"
                      />
                      {richDescCount === 0 && (
                        <div className="absolute top-2 left-3 text-sm text-faint pointer-events-none">
                          Кратко опишете ја услугата...
                        </div>
                      )}
                    </div>
                  </div>
                  {staffOptions.length > 0 && (
                    <div>
                      <label className={labelCls}>{t.staffAssignment}</label>
                      <p className="text-xs text-faint mb-2">{t.staffAssignmentHint}</p>
                      <div className="flex flex-wrap gap-2">
                        {staffOptions.map((s) => {
                          const checked = selectedStaffIds.includes(s.id);
                          return (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => toggleStaff(s.id)}
                              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                                checked
                                  ? 'border-danger/30 bg-danger/10 text-accent'
                                  : 'border-line/15 bg-surface text-muted hover:border-line/25'
                              }`}
                            >
                              <span className={`w-2 h-2 rounded-full ${checked ? 'bg-danger/100' : 'bg-gray-300'}`} />
                              {s.firstName} {s.lastName}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                  <div className="flex justify-end pt-2">
                    <button
                      onClick={() => setModalStep(2)}
                      disabled={!canProceedStep1()}
                      className="rounded-lg bg-brand px-5 py-2 text-sm font-semibold text-white hover:bg-brand/90 disabled:opacity-40 transition-colors"
                    >
                      {t.nextStep ?? 'Next →'}
                    </button>
                  </div>
                </div>
              )}

              {/* ── Step 2: Pricing ── */}
              {modalStep === 2 && (
                <div className="space-y-4">
                  {/* Pricing toggle */}
                  <div className="flex items-center justify-between py-1">
                    <div>
                      <p className="text-sm font-medium text-ink-2">{t.pricingEnabled ?? 'Show pricing'}</p>
                      <p className="text-xs text-faint mt-0.5">
                        {form.pricingEnabled ? t.servicePrice : (t.pricingOnRequest ?? 'On request')}
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={form.pricingEnabled}
                      onClick={() => setForm((f) => ({ ...f, pricingEnabled: !f.pricingEnabled, noShowDeposit: !f.pricingEnabled ? f.noShowDeposit : false }))}
                      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full transition-colors duration-150 ${form.pricingEnabled ? 'bg-brand' : 'bg-line/10'}`}
                    >
                      <span className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-surface shadow-sm transition-transform duration-150 ${form.pricingEnabled ? 'translate-x-4' : 'translate-x-0'}`} />
                    </button>
                  </div>

                  {/* Price — only if pricing enabled */}
                  {form.pricingEnabled && (
                    <div>
                      <label className={labelCls}>{t.servicePrice}</label>
                      <div className="relative">
                        <input
                          type="number"
                          min="0"
                          step="1"
                          className={inputCls}
                          value={form.price}
                          onChange={(e) => {
                            const val = e.target.value.replace(/[^0-9]/g, '');
                            setForm((f) => ({ ...f, price: val }));
                          }}
                          placeholder="500"
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-faint pointer-events-none">{t.currency}</span>
                      </div>
                    </div>
                  )}

                  {/* No-show deposit */}
                  <div>
                    <label className={`flex items-center gap-2.5 select-none ${form.pricingEnabled ? 'cursor-pointer' : 'cursor-not-allowed opacity-40'}`}>
                      <input
                        type="checkbox"
                        checked={form.noShowDeposit}
                        disabled={!form.pricingEnabled}
                        onChange={(e) => setForm((f) => ({ ...f, noShowDeposit: e.target.checked }))}
                        className="w-4 h-4 rounded border-line/25 text-accent focus:ring-brand cursor-pointer disabled:cursor-not-allowed"
                      />
                      <span className="text-sm font-medium text-ink-2">{t.noShowDepositLabel ?? 'No-show deposit'}</span>
                    </label>

                    {form.noShowDeposit && (
                      <div className="mt-3 pl-6 space-y-3">
                        {/* Type selector — percentage disabled if pricing off */}
                        <div className="flex gap-3">
                          {(['percentage', 'fixed'] as const).map((type) => {
                            const disabled = type === 'percentage' && !form.pricingEnabled;
                            return (
                              <label key={type} className={`flex items-center gap-1.5 text-sm ${disabled ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'}`}>
                                <input
                                  type="radio"
                                  name="depositType"
                                  value={type}
                                  checked={form.depositType === type}
                                  disabled={disabled}
                                  onChange={() => setForm((f) => ({ ...f, depositType: type, depositValue: '' }))}
                                  className="text-accent focus:ring-brand"
                                />
                                <span className="text-ink-2">
                                  {type === 'percentage' ? (t.depositTypePercentage ?? 'Percentage (%)') : t.depositTypeFixed}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                        <div className="relative max-w-[180px]">
                          <input
                            type="number"
                            min="0"
                            step="1"
                            className={`${inputCls} pr-12`}
                            value={form.depositValue}
                            onChange={(e) => {
                              const val = e.target.value.replace(/[^0-9]/g, '');
                              const num = Number(val);
                              if (form.depositType === 'percentage') {
                                setForm((f) => ({ ...f, depositValue: val === '' ? '' : String(Math.min(num, 100)) }));
                              } else {
                                const maxDep = form.price && Number(form.price) > 1 ? Number(form.price) - 1 : undefined;
                                setForm((f) => ({ ...f, depositValue: val === '' ? '' : (maxDep !== undefined ? String(Math.min(num, maxDep)) : val) }));
                              }
                            }}
                            placeholder={form.depositType === 'percentage' ? '20' : '100'}
                          />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-faint pointer-events-none">
                            {form.depositType === 'percentage' ? '%' : t.currency}
                          </span>
                        </div>
                        {form.depositValue && form.price && form.pricingEnabled && form.depositType === 'percentage' && (
                          <p className="text-xs text-faint">
                            = {Math.round(Number(form.price) * Number(form.depositValue) / 100).toLocaleString()} {t.currency}
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex gap-2 justify-between pt-2">
                    <button
                      onClick={() => setModalStep(1)}
                      className="rounded-lg border border-line/15 px-4 py-2 text-sm font-medium text-ink-2 hover:bg-line/[.04] transition-colors"
                    >
                      {t.prevStep ?? '← Back'}
                    </button>
                    <button
                      onClick={() => setModalStep(3)}
                      disabled={!canProceedStep2()}
                      className="rounded-lg bg-brand px-5 py-2 text-sm font-semibold text-white hover:bg-brand/90 disabled:opacity-40 transition-colors"
                    >
                      {t.nextStep ?? 'Next →'}
                    </button>
                  </div>
                </div>
              )}

              {/* ── Step 3: Duration ── */}
              {modalStep === 3 && (
                <div className="space-y-5">
                  {/* Mode toggle */}
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1">
                      <p className="text-sm font-medium text-ink-2">
                        {form.durationMode === 'slots'
                          ? (t.serviceDurationOn ?? 'Slot-based')
                          : (t.serviceDurationOff ?? 'Custom slots')}
                      </p>
                      <p className="text-xs text-faint mt-0.5">
                        {form.durationMode === 'slots'
                          ? (t.serviceDurationOnHint ?? 'Appointments are generated automatically based on duration.')
                          : (t.serviceDurationOffHint ?? 'Define your availability slots (shown on public profile).')}
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={form.durationMode === 'slots'}
                      onClick={() => setForm((f) => ({
                        ...f,
                        durationMode: f.durationMode === 'slots' ? 'custom' : 'slots',
                        durationMinutes: '',
                        customSlots: [],
                      }))}
                      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full transition-colors duration-150 ${form.durationMode === 'slots' ? 'bg-brand' : 'bg-line/10'}`}
                    >
                      <span className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-surface shadow-sm transition-transform duration-150 ${form.durationMode === 'slots' ? 'translate-x-4' : 'translate-x-0'}`} />
                    </button>
                  </div>

                  {/* Slot-based: duration in minutes */}
                  {form.durationMode === 'slots' && (
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className={labelCls}>{t.serviceDuration}</label>
                        <span className="text-xs text-faint">{t.optional ?? 'optional'}</span>
                      </div>
                      <div className="relative">
                        <input
                          type="number"
                          min="0"
                          max="300"
                          step="1"
                          className={inputCls}
                          value={form.durationMinutes}
                          onChange={(e) => {
                            const val = e.target.value.replace(/[^0-9]/g, '');
                            const num = Number(val);
                            setForm((f) => ({ ...f, durationMinutes: val === '' ? '' : String(Math.min(num, 300)) }));
                          }}
                          placeholder={t.noDuration ?? 'Leave blank if no fixed duration'}
                          autoFocus
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-faint pointer-events-none">min</span>
                      </div>
                    </div>
                  )}

                  {/* Custom slots: add/remove label list */}
                  {form.durationMode === 'custom' && (
                    <div className="space-y-2">
                      {form.customSlots.map((slot, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <input
                            className={`${inputCls} flex-1`}
                            value={slot}
                            onChange={(e) => {
                              const next = [...form.customSlots];
                              next[idx] = e.target.value;
                              setForm((f) => ({ ...f, customSlots: next }));
                            }}
                            placeholder={t.slotPlaceholder ?? 'e.g. After 9am'}
                            autoFocus={idx === form.customSlots.length - 1}
                          />
                          <button
                            type="button"
                            onClick={() => setForm((f) => ({ ...f, customSlots: f.customSlots.filter((_, i) => i !== idx) }))}
                            className="shrink-0 text-xs text-danger-2 hover:text-danger transition-colors px-1"
                          >
                            {t.removeSlot ?? 'Remove'}
                          </button>
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={() => setForm((f) => ({ ...f, customSlots: [...f.customSlots, ''] }))}
                        className="flex items-center gap-1.5 text-xs font-medium text-accent hover:text-link transition-colors"
                      >
                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                        </svg>
                        {t.addSlot ?? 'Add slot'}
                      </button>
                    </div>
                  )}

                  <div className="flex gap-2 justify-between pt-1">
                    <button
                      onClick={() => setModalStep(2)}
                      className="rounded-lg border border-line/15 px-4 py-2 text-sm font-medium text-ink-2 hover:bg-line/[.04] transition-colors"
                    >
                      {t.prevStep ?? '← Back'}
                    </button>
                    <button
                      onClick={handleSave}
                      disabled={submitting}
                      className="rounded-lg bg-brand px-5 py-2 text-sm font-semibold text-white hover:bg-brand/90 disabled:opacity-50 transition-colors"
                    >
                      {submitting ? t.autoSaving : t.save}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Delete confirm modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setDeleteTarget(null)} />
          <div className="relative w-full max-w-sm bg-surface rounded-2xl shadow-xl p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-danger/10 flex items-center justify-center shrink-0">
                <svg className="w-5 h-5 text-danger" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                </svg>
              </div>
              <div>
                <h3 className="text-sm font-semibold text-ink">{t.deleteService}</h3>
                <p className="text-xs text-muted mt-0.5">{deleteTarget.name}</p>
              </div>
            </div>
            <p className="text-sm text-muted mb-5">{t.confirmDeleteService}</p>
            <div className="flex gap-2 justify-end">
              <button
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border border-line/15 px-4 py-2 text-sm font-medium text-ink-2 hover:bg-line/[.04] transition-colors"
              >
                {t.cancel}
              </button>
              <button
                onClick={handleDelete}
                disabled={deleting}
                className="rounded-lg bg-danger/100 px-4 py-2 text-sm font-semibold text-white hover:bg-danger disabled:opacity-50 transition-colors"
              >
                {deleting ? '...' : t.delete}
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && <Toast {...toast} onClose={() => setToast(null)} />}
    </div>
  );
}
