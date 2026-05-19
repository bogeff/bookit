'use client';

import { useState, useId, useRef, useEffect, useCallback, useTransition } from 'react';
import { useLanguage } from '@/contexts/LanguageContext';

/* ── Types ── */
interface SubscriptionModel {
  id: string;
  name: string;
  monthlyPrice: number;
  discount: number;
  annualDiscount: number;
  trialDays: number;
  expiryDate: string | null;
  features: string[];
  isActive: boolean;
  isPopular: boolean;
  sortOrder: number;
}

type ModelForm = {
  name: string;
  monthlyPrice: number;
  discount: number;
  annualDiscount: number;
  trialDays: number;
  expiryDate: string; // YYYY-MM-DD or empty
  features: string[];
  isPopular: boolean;
};

type Toast = { id: number; msg: string; ok: boolean };

const EMPTY_FORM: ModelForm = {
  name: '',
  monthlyPrice: 0,
  discount: 0,
  annualDiscount: 0,
  trialDays: 0,
  expiryDate: '',
  features: [],
  isPopular: false,
};

/* ── Helpers ── */
function formatMKD(n: number) {
  return `${n.toLocaleString()} MKD`;
}
function formatExpiry(d: string | null) {
  if (!d) return '–';
  return new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}
function isExpired(expiryDate: string | null): boolean {
  if (!expiryDate) return false;
  return new Date(expiryDate) < new Date();
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/* ── Toast ── */
function ToastStack({ toasts, onDismiss }: { toasts: Toast[]; onDismiss: (id: number) => void }) {
  if (!toasts.length) return null;
  return (
    <div className="fixed bottom-6 right-6 z-[100] flex flex-col gap-2 pointer-events-none">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-lg text-sm font-medium pointer-events-auto transition-all duration-300 ${
            t.ok ? 'bg-emerald-600 text-white' : 'bg-red-600 text-white'
          }`}
        >
          {t.ok ? (
            <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          ) : (
            <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          )}
          {t.msg}
          <button onClick={() => onDismiss(t.id)} className="ml-1 opacity-70 hover:opacity-100">
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      ))}
    </div>
  );
}

/* ── Three-dots actions menu ── */
function ModelActionsMenu({ onEdit, onDelete }: { onEdit: () => void; onDelete: () => void }) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [menuPos, setMenuPos] = useState({ top: 0, right: 0 });
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function handle(e: MouseEvent) {
      if (
        menuRef.current && !menuRef.current.contains(e.target as Node) &&
        btnRef.current && !btnRef.current.contains(e.target as Node)
      ) setOpen(false);
    }
    function handleKey(e: KeyboardEvent) { if (e.key === 'Escape') setOpen(false); }
    window.addEventListener('mousedown', handle);
    window.addEventListener('keydown', handleKey);
    return () => { window.removeEventListener('mousedown', handle); window.removeEventListener('keydown', handleKey); };
  }, [open]);

  function handleToggle(e: React.MouseEvent) {
    e.stopPropagation();
    if (!open && btnRef.current) {
      const rect = btnRef.current.getBoundingClientRect();
      setMenuPos({ top: rect.bottom + 4, right: window.innerWidth - rect.right });
    }
    setOpen((o) => !o);
  }

  return (
    <div className="flex justify-end">
      <button
        ref={btnRef}
        onClick={handleToggle}
        className="w-8 h-8 rounded-lg flex items-center justify-center text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors"
        title="Actions"
      >
        <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
          <circle cx="12" cy="5" r="1.5" />
          <circle cx="12" cy="12" r="1.5" />
          <circle cx="12" cy="19" r="1.5" />
        </svg>
      </button>
      {open && (
        <div
          ref={menuRef}
          style={{ position: 'fixed', top: menuPos.top, right: menuPos.right, zIndex: 9999 }}
          className="w-40 bg-white rounded-xl shadow-xl ring-1 ring-gray-200 py-1.5 text-sm"
        >
          <button
            onClick={() => { setOpen(false); onEdit(); }}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-gray-700 hover:bg-gray-50 transition-colors text-left"
          >
            <svg className="w-4 h-4 text-gray-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
            </svg>
            {t.editModel}
          </button>
          <div className="my-1 border-t border-gray-100" />
          <button
            onClick={() => { setOpen(false); onDelete(); }}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-red-500 hover:bg-red-50 transition-colors text-left"
          >
            <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
            </svg>
            {t.deleteModel}
          </button>
        </div>
      )}
    </div>
  );
}

/* ── Price display helper ── */
function PriceDisplay({ price, freeLabel }: { price: number; freeLabel: string }) {
  const { t } = useLanguage();
  if (price === 0) {
    return <span className="font-bold text-emerald-600">{freeLabel}</span>;
  }
  return (
    <span className="font-bold text-[#E80819] tabular-nums">
      {price.toLocaleString()}{' '}
      <span className="text-xs text-gray-400 font-normal">{t.denarsLabel ?? 'denars'}</span>
    </span>
  );
}

/* ── Main Page ── */
export default function SubscriptionModelsPage() {
  const { t } = useLanguage();
  const formId = useId();

  const [models, setModels] = useState<SubscriptionModel[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [toasts, setToasts] = useState<Toast[]>([]);

  /* Modal state */
  const [modalOpen, setModalOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<SubscriptionModel | null>(null);
  const [form, setForm] = useState<ModelForm>(EMPTY_FORM);
  const [featuresRaw, setFeaturesRaw] = useState('');
  const [saving, setSaving] = useState(false);

  /* Delete confirm */
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  /* Import */
  const [importLoading, setImportLoading] = useState(false);
  const importRef = useRef<HTMLInputElement>(null);

  /* Drag-and-drop reorder */
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [reordering, startReorderTransition] = useTransition();

  /* ── Load models from API ── */
  const loadModels = useCallback(() => {
    setLoadingData(true);
    fetch('/api/v1/internal/config/subscription-models')
      .then((r) => r.json())
      .then((json) => { if (json.success) setModels(json.data ?? []); })
      .catch(() => {})
      .finally(() => setLoadingData(false));
  }, []);

  useEffect(() => { loadModels(); }, [loadModels]);

  /* ── Shared reorder logic — called by both drag-drop and mobile buttons ── */
  function applyReorder(reordered: SubscriptionModel[]) {
    setModels(reordered);
    startReorderTransition(() => {
      fetch('/api/v1/internal/config/subscription-models/reorder', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: reordered.map((m) => m.id) }),
      })
        .then((r) => r.json())
        .then((json) => { if (!json.success) showToast(t.modelSaveFailed, false); })
        .catch(() => showToast(t.modelSaveFailed, false));
    });
  }

  /* ── Mobile: move item at fromIndex to toIndex ── */
  function moveModel(fromIndex: number, toIndex: number) {
    const reordered = [...models];
    const [moved] = reordered.splice(fromIndex, 1);
    reordered.splice(toIndex, 0, moved);
    applyReorder(reordered);
  }

  /* ── Desktop drag helpers ── */
  function handleDragStart(index: number) {
    setDragIndex(index);
  }
  function handleDragEnter(index: number) {
    if (index !== dragIndex) setDragOverIndex(index);
  }
  function handleDragEnd() {
    const from = dragIndex;
    const to = dragOverIndex;
    setDragIndex(null);
    setDragOverIndex(null);
    if (from === null || to === null || from === to) return;
    const reordered = [...models];
    const [moved] = reordered.splice(from, 1);
    reordered.splice(to, 0, moved);
    applyReorder(reordered);
  }

  /* ── Toast helpers ── */
  let toastSeq = 0;
  function showToast(msg: string, ok: boolean) {
    const id = ++toastSeq + Date.now();
    setToasts((prev) => [...prev, { id, msg, ok }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 3500);
  }
  function dismissToast(id: number) {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }

  /* ── Open modal ── */
  function openAdd() {
    setEditTarget(null);
    setForm(EMPTY_FORM);
    setFeaturesRaw('');
    setModalOpen(true);
  }
  function openEdit(model: SubscriptionModel) {
    setEditTarget(model);
    setForm({
      name: model.name,
      monthlyPrice: model.monthlyPrice,
      discount: model.discount,
      annualDiscount: model.annualDiscount,
      trialDays: model.trialDays,
      expiryDate: model.expiryDate ? model.expiryDate.slice(0, 10) : '',
      features: model.features,
      isPopular: model.isPopular,
    });
    setFeaturesRaw(model.features.join('\n'));
    setModalOpen(true);
  }
  function closeModal() {
    setModalOpen(false);
    setTimeout(() => { setEditTarget(null); setForm(EMPTY_FORM); setFeaturesRaw(''); }, 200);
  }

  /* ── Save ── */
  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim()) return;
    setSaving(true);
    const features = featuresRaw.split('\n').map((l) => l.trim()).filter(Boolean);
    const body = {
      name: form.name.trim(),
      monthlyPrice: form.monthlyPrice || 0,
      discount: form.discount || 0,
      annualDiscount: form.annualDiscount || 0,
      trialDays: form.trialDays || 0,
      expiryDate: form.expiryDate || null,
      features,
      isPopular: form.isPopular,
    };
    try {
      let res: Response;
      if (editTarget) {
        res = await fetch(`/api/v1/internal/config/subscription-models/${editTarget.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
      } else {
        res = await fetch('/api/v1/internal/config/subscription-models', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
      }
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error?.message ?? 'Failed');
      if (editTarget) {
        setModels((prev) => prev.map((m) =>
          m.id === editTarget.id
            ? json.data
            : json.data.isPopular ? { ...m, isPopular: false } : m
        ));
      } else {
        setModels((prev) => [
          ...(json.data.isPopular ? prev.map((m) => ({ ...m, isPopular: false })) : prev),
          json.data,
        ]);
      }
      showToast(t.modelSaved, true);
      closeModal();
    } catch {
      showToast(t.modelSaveFailed, false);
    } finally {
      setSaving(false);
    }
  }

  /* ── Delete ── */
  async function confirmDelete(id: string) {
    setDeleting(true);
    try {
      const res = await fetch(`/api/v1/internal/config/subscription-models/${id}`, { method: 'DELETE' });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error?.message ?? 'Failed');
      setModels((prev) => prev.filter((m) => m.id !== id));
      showToast(t.modelDeleted, true);
    } catch {
      showToast(t.modelSaveFailed, false);
    } finally {
      setDeleting(false);
      setDeleteId(null);
    }
  }

  /* ── Export ── */
  function handleExport() {
    if (!models.length) return;
    const lines = ['<?xml version="1.0" encoding="UTF-8"?>', '<subscriptionModels>'];
    for (const m of models) {
      lines.push('  <model>');
      lines.push(`    <name>${escapeXml(m.name)}</name>`);
      lines.push(`    <monthlyPrice>${m.monthlyPrice}</monthlyPrice>`);
      lines.push(`    <discount>${m.discount}</discount>`);
      lines.push(`    <annualDiscount>${m.annualDiscount}</annualDiscount>`);
      lines.push(`    <trialDays>${m.trialDays}</trialDays>`);
      lines.push(`    <expiryDate>${m.expiryDate ?? ''}</expiryDate>`);
      lines.push('    <features>');
      for (const f of m.features) lines.push(`      <feature>${escapeXml(f)}</feature>`);
      lines.push('    </features>');
      lines.push(`    <isActive>${m.isActive}</isActive>`);
      lines.push(`    <isPopular>${m.isPopular}</isPopular>`);
      lines.push(`    <sortOrder>${m.sortOrder}</sortOrder>`);
      lines.push('  </model>');
    }
    lines.push('</subscriptionModels>');
    const blob = new Blob([lines.join('\n')], { type: 'application/xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `subscription-models-${new Date().toISOString().slice(0, 10)}.xml`;
    a.click();
    URL.revokeObjectURL(url);
  }

  /* ── Import ── */
  async function handleImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setImportLoading(true);
    try {
      const text = await file.text();
      const doc = new DOMParser().parseFromString(text, 'application/xml');
      if (doc.querySelector('parsererror')) {
        showToast(t.importFailed ?? 'Invalid XML file', false);
        return;
      }
      const modelEls = Array.from(doc.querySelectorAll('subscriptionModels > model'));
      if (!modelEls.length) {
        showToast(t.importEmpty ?? 'No models found in file', false);
        return;
      }
      let imported = 0;
      let failed = 0;
      for (const el of modelEls) {
        const getText = (tag: string) => el.querySelector(tag)?.textContent?.trim() ?? '';
        const features = Array.from(el.querySelectorAll('features > feature'))
          .map((f) => f.textContent?.trim() ?? '').filter(Boolean);
        const body = {
          name: getText('name'),
          monthlyPrice: Number(getText('monthlyPrice')) || 0,
          discount: Number(getText('discount')) || 0,
          annualDiscount: Number(getText('annualDiscount')) || 0,
          trialDays: Number(getText('trialDays')) || 0,
          expiryDate: getText('expiryDate') || null,
          features,
          isPopular: getText('isPopular') === 'true',
        };
        if (!body.name) { failed++; continue; }
        try {
          // If a model with the same name already exists, update it instead of creating a duplicate
          const existing = models.find((m) => m.name.trim().toLowerCase() === body.name.trim().toLowerCase());
          const res = existing
            ? await fetch(`/api/v1/internal/config/subscription-models/${existing.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
              })
            : await fetch('/api/v1/internal/config/subscription-models', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
              });
          const json = await res.json();
          if (!res.ok || !json.success) failed++; else imported++;
        } catch { failed++; }
      }
      loadModels();
      if (imported > 0) {
        showToast(`${imported} ${t.importedModels ?? 'model(s) imported'}${failed ? `, ${failed} failed` : ''}`, true);
      } else {
        showToast(t.importFailed ?? 'Import failed', false);
      }
    } catch {
      showToast(t.importFailed ?? 'Import failed', false);
    } finally {
      setImportLoading(false);
    }
  }

  const freeLabel = t.freeLabel ?? 'Free';

  return (
    <>
      <ToastStack toasts={toasts} onDismiss={dismissToast} />

      <div className="p-6 sm:p-8 max-w-7xl mx-auto">
        {/* Add button + reorder hint */}
        <div className="flex items-center justify-between mb-6 gap-3">
          <div className="flex items-center gap-2 text-xs text-gray-400 min-h-[1.5rem]">
            {reordering && (
              <>
                <svg className="w-3.5 h-3.5 animate-spin text-[#E80819]" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                <span className="text-[#E80819] font-medium">{t.savingOrder ?? 'Saving order…'}</span>
              </>
            )}
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {/* Export */}
            <button
              onClick={handleExport}
              disabled={!models.length || loadingData}
              className="inline-flex items-center gap-2 bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 text-sm font-semibold px-4 py-2.5 rounded-xl transition-colors shadow-sm shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
              </svg>
              {t.exportModels ?? 'Export'}
            </button>
            {/* Import */}
            <button
              onClick={() => importRef.current?.click()}
              disabled={importLoading}
              className="inline-flex items-center gap-2 bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 text-sm font-semibold px-4 py-2.5 rounded-xl transition-colors shadow-sm shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {importLoading ? (
                <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
              ) : (
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l4-4m0 0l4 4m-4-4v12" />
                </svg>
              )}
              {t.importModels ?? 'Import'}
            </button>
            <input ref={importRef} type="file" accept=".xml" onChange={handleImport} className="hidden" />
            {/* Add */}
            <button
              onClick={openAdd}
              className="inline-flex items-center gap-2 bg-[#E80819] hover:bg-[#cc0614] active:bg-[#9b0010] text-white text-sm font-semibold px-4 py-2.5 rounded-xl transition-colors shadow-sm shrink-0"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
              {t.addModelBtn}
            </button>
          </div>
        </div>

        {/* Loading skeleton */}
        {loadingData && (
          <div className="flex justify-center py-16">
            <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#E80819] border-t-transparent" />
          </div>
        )}

        {/* Models grid (mobile) */}
        {!loadingData && (
          <div className="sm:hidden space-y-3">
            {models.map((m, i) => (
              <div key={m.id} className={`rounded-2xl border shadow-sm p-4 ${isExpired(m.expiryDate) ? 'bg-red-50 border-red-100' : 'bg-white border-gray-100'}`}>
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 mb-0.5">
                      {/* Mobile up/down reorder buttons */}
                      <div className="flex flex-col gap-0.5 shrink-0">
                        <button
                          disabled={i === 0}
                          onClick={() => moveModel(i, i - 1)}
                          className="w-5 h-5 rounded flex items-center justify-center text-gray-300 hover:text-gray-500 disabled:opacity-20 transition-colors"
                        >
                          <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 15l7-7 7 7" />
                          </svg>
                        </button>
                        <button
                          disabled={i === models.length - 1}
                          onClick={() => moveModel(i, i + 1)}
                          className="w-5 h-5 rounded flex items-center justify-center text-gray-300 hover:text-gray-500 disabled:opacity-20 transition-colors"
                        >
                          <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" />
                          </svg>
                        </button>
                      </div>
                      <p className="font-semibold text-gray-900">{m.name}</p>
                    </div>
                    <p className="text-lg font-bold mt-0.5 pl-7">
                      <PriceDisplay price={m.monthlyPrice} freeLabel={freeLabel} />
                    </p>
                  </div>
                  {m.discount > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold shrink-0">
                      -{m.discount}% {t.discountBadge}
                    </span>
                  )}
                </div>
                <div className="flex gap-3 text-xs text-gray-500 mb-3">
                  {m.trialDays > 0 && <span>{m.trialDays}d {t.trialDaysLabel.split(' ')[0]}</span>}
                  {m.expiryDate && (
                    <span className={isExpired(m.expiryDate) ? 'text-red-500 font-medium' : ''}>
                      {t.expiryDateCol}: {formatExpiry(m.expiryDate)}
                      {isExpired(m.expiryDate) && ' ⚠'}
                    </span>
                  )}
                </div>
                {m.features.length > 0 && (
                  <ul className="space-y-0.5 mb-3">
                    {m.features.slice(0, 3).map((f) => (
                      <li key={f} className="flex items-center gap-1.5 text-xs text-gray-600">
                        <svg className="w-3 h-3 text-emerald-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                        </svg>
                        {f}
                      </li>
                    ))}
                    {m.features.length > 3 && (
                      <li className="text-xs text-gray-400">+{m.features.length - 3} more</li>
                    )}
                  </ul>
                )}
                <div className="flex gap-2 pt-2 border-t border-gray-50">
                  <button
                    onClick={() => openEdit(m)}
                    className="flex-1 py-1.5 rounded-lg text-xs font-medium text-[#E80819] hover:bg-red-50 transition-colors text-center"
                  >
                    {t.editModel}
                  </button>
                  <button
                    onClick={() => setDeleteId(m.id)}
                    className="flex-1 py-1.5 rounded-lg text-xs font-medium text-red-500 hover:bg-red-50 transition-colors text-center"
                  >
                    {t.deleteModel}
                  </button>
                </div>
              </div>
            ))}
            {models.length === 0 && (
              <div className="bg-white rounded-2xl border border-gray-100 shadow-sm px-6 py-16 text-center">
                <svg className="w-10 h-10 text-gray-200 mx-auto mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
                </svg>
                <p className="text-sm font-medium text-gray-500">{t.noModelsYet}</p>
                <p className="text-xs text-gray-400 mt-1">{t.noModelsDesc}</p>
              </div>
            )}
          </div>
        )}

        {/* Desktop table */}
        {!loadingData && (
          <div className="hidden sm:block bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100 bg-gray-50/50">
                    <th className="w-8 pl-3 py-3.5" />
                    <th className="px-5 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">{t.modelNameCol}</th>
                    <th className="px-5 py-3.5 text-right text-xs font-semibold text-gray-500 uppercase tracking-wide">{t.monthlyPriceCol}</th>
                    <th className="px-5 py-3.5 text-center text-xs font-semibold text-gray-500 uppercase tracking-wide">{t.discountCol}</th>
                    <th className="px-5 py-3.5 text-center text-xs font-semibold text-gray-500 uppercase tracking-wide">{t.annualDiscountLabel ?? 'Annual'}</th>
                    <th className="px-5 py-3.5 text-center text-xs font-semibold text-gray-500 uppercase tracking-wide">{t.trialDaysCol}</th>
                    <th className="px-5 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">{t.expiryDateCol}</th>
                    <th className="px-5 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">{t.featuresLabel}</th>
                    <th className="px-5 py-3.5" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {models.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-5 py-16 text-center">
                        <div className="flex flex-col items-center gap-3">
                          <div className="w-14 h-14 rounded-2xl bg-gray-100 flex items-center justify-center">
                            <svg className="w-7 h-7 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
                            </svg>
                          </div>
                          <div>
                            <p className="text-sm font-medium text-gray-500">{t.noModelsYet}</p>
                            <p className="text-xs text-gray-400 mt-0.5">{t.noModelsDesc}</p>
                          </div>
                          <button
                            onClick={openAdd}
                            className="mt-1 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#E80819] text-white text-sm font-medium hover:bg-[#cc0614] transition-colors"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                            </svg>
                            {t.addModelBtn}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    models.map((m, i) => (
                      <tr
                        key={m.id}
                        draggable
                        onDragStart={() => handleDragStart(i)}
                        onDragEnter={() => handleDragEnter(i)}
                        onDragEnd={handleDragEnd}
                        onDragOver={(e) => e.preventDefault()}
                        className={`group transition-colors duration-100 ${
                          isExpired(m.expiryDate)
                            ? 'bg-red-50/60'
                            : dragOverIndex === i && dragIndex !== i
                            ? 'bg-red-50 border-t-2 border-t-red-400'
                            : dragIndex === i
                            ? 'opacity-40'
                            : 'hover:bg-gray-50/60'
                        }`}
                      >
                        {/* Drag handle */}
                        <td className="pl-3 py-4 w-8">
                          <div className="cursor-grab active:cursor-grabbing text-gray-300 group-hover:text-gray-400 transition-colors select-none">
                            <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                              <circle cx="7" cy="5" r="1.5" /><circle cx="13" cy="5" r="1.5" />
                              <circle cx="7" cy="10" r="1.5" /><circle cx="13" cy="10" r="1.5" />
                              <circle cx="7" cy="15" r="1.5" /><circle cx="13" cy="15" r="1.5" />
                            </svg>
                          </div>
                        </td>
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-2">
                            <p className="font-semibold text-gray-900">{m.name}</p>
                            {m.isPopular && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-50 text-[#E80819] text-xs font-semibold">
                                <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                                  <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                                </svg>
                                {t.popularBadge ?? 'Most Popular'}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-5 py-4 text-right">
                          <PriceDisplay price={m.monthlyPrice} freeLabel={freeLabel} />
                        </td>
                        <td className="px-5 py-4 text-center">
                          {m.discount > 0 ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold">
                              -{m.discount}% {t.discountBadge}
                            </span>
                          ) : (
                            <span className="text-gray-300">–</span>
                          )}
                        </td>
                        <td className="px-5 py-4 text-center">
                          {m.annualDiscount > 0 ? (
                            <div className="flex flex-col items-center gap-1">
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-red-50 text-[#E80819] text-xs font-semibold">
                                -{m.annualDiscount}%
                              </span>
                              {m.monthlyPrice > 0 && (
                                <span className="text-xs text-gray-400 tabular-nums">
                                  {Math.round(m.monthlyPrice * (1 - m.annualDiscount / 100) * 12).toLocaleString()} {t.denarsLabel ?? 'denars'} {t.annually ?? 'annually'}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-gray-300">–</span>
                          )}
                        </td>
                        <td className="px-5 py-4 text-center">
                          {m.trialDays > 0 ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-xs font-medium">
                              {m.trialDays}d
                            </span>
                          ) : (
                            <span className="text-gray-300">–</span>
                          )}
                        </td>
                        <td className="px-5 py-4 text-gray-500 whitespace-nowrap">
                          {formatExpiry(m.expiryDate)}
                        </td>
                        <td className="px-5 py-4">
                          <ul className="space-y-0.5 max-w-xs">
                            {m.features.slice(0, 3).map((f) => (
                              <li key={f} className="flex items-center gap-1.5 text-xs text-gray-600">
                                <svg className="w-3 h-3 text-emerald-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                                </svg>
                                {f}
                              </li>
                            ))}
                            {m.features.length > 3 && (
                              <li className="relative group/tip text-xs text-[#E80819] pl-0 cursor-help inline-flex items-center gap-1">
                                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                                </svg>
                                +{m.features.length - 3} more
                                <div className="absolute bottom-full left-0 mb-2 hidden group-hover/tip:block z-50 bg-gray-900 text-white text-xs rounded-xl p-3 w-52 shadow-xl pointer-events-none">
                                  <div className="space-y-1.5">
                                    {m.features.slice(3).map((f, fi) => (
                                      <div key={fi} className="flex items-start gap-1.5">
                                        <svg className="w-2.5 h-2.5 text-emerald-400 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                                        </svg>
                                        <span>{f}</span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              </li>
                            )}
                            {m.features.length === 0 && <li className="text-gray-300 text-xs">–</li>}
                          </ul>
                        </td>
                        <td className="px-5 py-4 overflow-visible">
                          <ModelActionsMenu
                            onEdit={() => openEdit(m)}
                            onDelete={() => setDeleteId(m.id)}
                          />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Drag-to-reorder hint */}
        {!loadingData && models.length > 1 && (
          <div className="hidden sm:flex items-center gap-1.5 mt-3 text-xs text-gray-400">
            <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 20 20">
              <circle cx="7" cy="5" r="1.2" /><circle cx="13" cy="5" r="1.2" />
              <circle cx="7" cy="10" r="1.2" /><circle cx="13" cy="10" r="1.2" />
              <circle cx="7" cy="15" r="1.2" /><circle cx="13" cy="15" r="1.2" />
            </svg>
            <span>{t.dragToReorder ?? 'Drag rows to reorder'}</span>
          </div>
        )}

      </div>

      {/* ── Add/Edit Modal ── */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            aria-label="Close"
            onClick={closeModal}
            className="absolute inset-0 bg-black/40 backdrop-blur-sm"
          />
          <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl ring-1 ring-gray-200 overflow-hidden flex flex-col max-h-[90vh]">
            {/* Header */}
            <div className="flex items-start justify-between px-6 py-5 border-b border-gray-100 shrink-0">
              <div>
                <h2 className="text-base font-semibold text-gray-900">
                  {editTarget ? t.editModelTitle : t.addModelTitle}
                </h2>
                <p className="text-xs text-gray-400 mt-0.5">{t.subscriptionModelsDesc}</p>
              </div>
              <button
                onClick={closeModal}
                className="ml-4 w-8 h-8 rounded-lg flex items-center justify-center text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors shrink-0"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Form */}
            <form id={formId} onSubmit={handleSave} noValidate className="overflow-y-auto">
              <div className="px-6 py-5 space-y-4">
                {/* Most Popular toggle */}
                <label className="flex items-center gap-3 p-3.5 rounded-xl border border-gray-200 cursor-pointer hover:bg-gray-50 transition-colors group">
                  <div className="relative">
                    <input
                      type="checkbox"
                      checked={form.isPopular}
                      onChange={(e) => setForm((f) => ({ ...f, isPopular: e.target.checked }))}
                      className="sr-only"
                    />
                    <div className={`w-10 h-6 rounded-full transition-colors duration-200 ${form.isPopular ? 'bg-[#E80819]' : 'bg-gray-200'}`} />
                    <div className={`absolute top-1 w-4 h-4 rounded-full bg-white shadow transition-transform duration-200 ${form.isPopular ? 'translate-x-5' : 'translate-x-1'}`} />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-800 flex items-center gap-1.5">
                      <svg className={`w-3.5 h-3.5 transition-colors ${form.isPopular ? 'text-[#E80819]' : 'text-gray-300'}`} fill="currentColor" viewBox="0 0 20 20">
                        <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                      </svg>
                      {t.popularBadge ?? 'Most Popular'}
                    </p>
                    <p className="text-xs text-gray-400 mt-0.5">{t.popularHint ?? 'Highlighted on the home page. Only one plan can be featured.'}</p>
                  </div>
                </label>

                {/* Name */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">
                    {t.modelNameLabel} <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder={t.modelNamePlaceholder}
                    required
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#E80819] focus:border-transparent placeholder-gray-400 transition"
                  />
                </div>

                {/* Monthly price */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">
                    {t.monthlyPriceLabel}
                    <span className="ml-1.5 text-xs text-gray-400 font-normal">
                      ({t.optionalLabel ?? 'optional — leave 0 for free'})
                    </span>
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      min={0}
                      value={form.monthlyPrice || ''}
                      onChange={(e) => setForm((f) => ({ ...f, monthlyPrice: Number(e.target.value) || 0 }))}
                      placeholder="0"
                      className="w-full pl-3.5 pr-14 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#E80819] focus:border-transparent transition"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400">MKD</span>
                  </div>
                  {form.monthlyPrice === 0 && (
                    <p className="mt-1 text-xs text-emerald-600 font-medium">
                      ✓ {t.freeLabel ?? 'Free'} — {t.freePlanNote ?? 'displayed as free on the home page'}
                    </p>
                  )}
                </div>

                {/* Occasional discount + Annual discount */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">
                      {t.discountLabel}
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={form.discount || ''}
                        onChange={(e) => setForm((f) => ({ ...f, discount: Number(e.target.value) || 0 }))}
                        className="w-full pl-3.5 pr-8 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#E80819] focus:border-transparent transition"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400">%</span>
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">
                      {t.annualDiscountLabel ?? 'Annual discount (%)'}
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={form.annualDiscount || ''}
                        onChange={(e) => setForm((f) => ({ ...f, annualDiscount: Number(e.target.value) || 0 }))}
                        placeholder="0"
                        className="w-full pl-3.5 pr-8 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#E80819] focus:border-transparent transition"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400">%</span>
                    </div>
                    {form.annualDiscount > 0 && form.monthlyPrice > 0 && (
                      <p className="mt-1 text-xs text-[#E80819] font-medium">
                        = {formatMKD(Math.round(form.monthlyPrice * (1 - form.annualDiscount / 100)))}/{t.perMonth ?? 'mo'} {t.annualLabel ?? 'annual'}
                      </p>
                    )}
                  </div>
                </div>

                {/* Trial days + Expiry date */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">
                      {t.trialDaysLabel}
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        min={0}
                        value={form.trialDays || ''}
                        onChange={(e) => setForm((f) => ({ ...f, trialDays: Number(e.target.value) || 0 }))}
                        className="w-full pl-3.5 pr-8 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#E80819] focus:border-transparent transition"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400">d</span>
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">
                      {t.expiryDateLabel}
                    </label>
                    <input
                      type="date"
                      value={form.expiryDate}
                      onChange={(e) => setForm((f) => ({ ...f, expiryDate: e.target.value }))}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#E80819] focus:border-transparent transition"
                    />
                  </div>
                </div>

                {/* Features */}
                <div>
                  <div className="flex items-baseline justify-between mb-1.5">
                    <label className="block text-sm font-medium text-gray-700">
                      {t.featuresLabel}
                    </label>
                    <span className="text-xs text-gray-400">{t.featuresHint}</span>
                  </div>
                  <textarea
                    value={featuresRaw}
                    onChange={(e) => setFeaturesRaw(e.target.value)}
                    placeholder={t.featuresPlaceholder}
                    rows={5}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#E80819] focus:border-transparent placeholder-gray-400 transition resize-none"
                  />
                  {/* Live feature preview */}
                  {featuresRaw.trim() && (
                    <ul className="mt-2 space-y-1">
                      {featuresRaw.split('\n').map((l) => l.trim()).filter(Boolean).map((f, i) => (
                        <li key={i} className="flex items-center gap-1.5 text-xs text-gray-600">
                          <svg className="w-3 h-3 text-emerald-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                          </svg>
                          {f}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Live pricing preview */}
                {form.monthlyPrice > 0 && form.discount > 0 && (
                  <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-100">
                    <svg className="w-4 h-4 text-emerald-600 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z" />
                    </svg>
                    <span className="text-sm text-emerald-700">
                      Effective price:{' '}
                      <strong className="tabular-nums">
                        {formatMKD(Math.round(form.monthlyPrice * (1 - form.discount / 100)))}/{t.perMonth ?? 'mo'}
                      </strong>
                      {' '}after {form.discount}% {t.discountBadge}
                    </span>
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="px-6 py-4 bg-gray-50/60 border-t border-gray-100 flex items-center justify-between gap-3 shrink-0">
                <button
                  type="button"
                  onClick={closeModal}
                  className="text-sm text-gray-500 hover:text-gray-700 transition-colors"
                >
                  {t.cancel ?? 'Cancel'}
                </button>
                <button
                  type="submit"
                  form={formId}
                  disabled={saving || !form.name.trim()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#E80819] hover:bg-[#cc0614] active:bg-[#9b0010] disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors shadow-sm"
                >
                  {saving ? (
                    <>
                      <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                      </svg>
                      {t.loadingLabel ?? 'Saving…'}
                    </>
                  ) : (
                    <>
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                      </svg>
                      {t.save ?? 'Save'}
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Delete Confirm Modal ── */}
      {deleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            aria-label="Close"
            onClick={() => setDeleteId(null)}
            className="absolute inset-0 bg-black/40 backdrop-blur-sm"
          />
          <div className="relative w-full max-w-sm bg-white rounded-2xl shadow-2xl ring-1 ring-gray-200 p-6 text-center">
            <div className="w-12 h-12 rounded-full bg-red-50 flex items-center justify-center mx-auto mb-4">
              <svg className="w-6 h-6 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
            </div>
            <h3 className="text-base font-semibold text-gray-900 mb-1">
              {t.deleteModel}?
            </h3>
            <p className="text-sm text-gray-500 mb-5">
              {t.noModelsDesc}
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => setDeleteId(null)}
                disabled={deleting}
                className="flex-1 py-2.5 rounded-xl border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors disabled:opacity-60"
              >
                {t.cancel ?? 'Cancel'}
              </button>
              <button
                onClick={() => confirmDelete(deleteId)}
                disabled={deleting}
                className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-sm font-semibold text-white transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
              >
                {deleting ? (
                  <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                ) : t.deleteModel}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
