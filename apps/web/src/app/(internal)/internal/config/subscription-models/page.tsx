'use client';

import { useState, useId, useRef, useEffect } from 'react';
import Link from 'next/link';
import { useLanguage } from '@/contexts/LanguageContext';

/* ── Types ── */
interface SubscriptionModel {
  id: string;
  name: string;
  monthlyPrice: number;
  discount: number;
  trialDays: number;
  expiryDate: string;
  features: string[];
}

type Toast = { id: number; msg: string; ok: boolean };

const EMPTY_MODEL: Omit<SubscriptionModel, 'id'> = {
  name: '',
  monthlyPrice: 0,
  discount: 0,
  trialDays: 0,
  expiryDate: '',
  features: [],
};

async function apiFetch<T>(path: string, opts: RequestInit = {}): Promise<T> {
  const res = await fetch(`/api/v1/internal/${path}`, {
    headers: { 'Content-Type': 'application/json', ...opts.headers },
    ...opts,
  });
  const json = await res.json();
  if (!res.ok || !json.success) throw new Error(json.error?.message ?? 'Request failed');
  return json.data as T;
}

function normalizeModel(m: Record<string, unknown>): SubscriptionModel {
  const exp = m.expiryDate as string | null;
  return {
    id: m.id as string,
    name: m.name as string,
    monthlyPrice: m.monthlyPrice as number,
    discount: m.discount as number,
    trialDays: m.trialDays as number,
    expiryDate: exp ? exp.slice(0, 10) : '',
    features: m.features as string[],
  };
}

/* ── Helpers ── */
function formatMKD(n: number) {
  return `${n.toLocaleString()} MKD`;
}
function formatExpiry(d: string) {
  if (!d) return '–';
  return new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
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
            t.ok
              ? 'bg-emerald-600 text-white'
              : 'bg-red-600 text-white'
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
function ModelActionsMenu({
  onEdit, onDelete,
}: {
  onEdit: () => void;
  onDelete: () => void;
}) {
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

/* ── Main Page ── */
export default function SubscriptionModelsPage() {
  const { t } = useLanguage();
  const formId = useId();

  const [models, setModels] = useState<SubscriptionModel[]>([]);
  const [loading, setLoading] = useState(true);
  const [toasts, setToasts] = useState<Toast[]>([]);

  /* Modal state */
  const [modalOpen, setModalOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<SubscriptionModel | null>(null);
  const [form, setForm] = useState<Omit<SubscriptionModel, 'id'>>(EMPTY_MODEL);
  const [featuresRaw, setFeaturesRaw] = useState('');
  const [saving, setSaving] = useState(false);

  /* Delete confirm */
  const [deleteId, setDeleteId] = useState<string | null>(null);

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

  useEffect(() => {
    apiFetch<Record<string, unknown>[]>('subscription-models')
      .then((data) => setModels(data.map(normalizeModel)))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  /* ── Open modal ── */
  function openAdd() {
    setEditTarget(null);
    setForm(EMPTY_MODEL);
    setFeaturesRaw('');
    setModalOpen(true);
  }
  function openEdit(model: SubscriptionModel) {
    setEditTarget(model);
    setForm({
      name: model.name,
      monthlyPrice: model.monthlyPrice,
      discount: model.discount,
      trialDays: model.trialDays,
      expiryDate: model.expiryDate,
      features: model.features,
    });
    setFeaturesRaw(model.features.join('\n'));
    setModalOpen(true);
  }
  function closeModal() {
    setModalOpen(false);
    setTimeout(() => { setEditTarget(null); setForm(EMPTY_MODEL); setFeaturesRaw(''); }, 200);
  }

  /* ── Save ── */
  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim()) return;
    setSaving(true);
    const features = featuresRaw
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    try {
      const body = {
        name: form.name.trim(),
        monthlyPrice: form.monthlyPrice,
        discount: form.discount,
        trialDays: form.trialDays,
        expiryDate: form.expiryDate || null,
        features,
      };
      if (editTarget) {
        const updated = await apiFetch<Record<string, unknown>>(
          `subscription-models/${editTarget.id}`,
          { method: 'PUT', body: JSON.stringify(body) }
        );
        setModels((prev) =>
          prev.map((m) => (m.id === editTarget.id ? normalizeModel(updated) : m))
        );
      } else {
        const created = await apiFetch<Record<string, unknown>>(
          'subscription-models',
          { method: 'POST', body: JSON.stringify(body) }
        );
        setModels((prev) => [...prev, normalizeModel(created)]);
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
    try {
      await apiFetch(`subscription-models/${id}`, { method: 'DELETE' });
      setModels((prev) => prev.filter((m) => m.id !== id));
      showToast(t.modelDeleted, true);
    } catch {
      showToast(t.modelSaveFailed, false);
    }
    setDeleteId(null);
  }

  return (
    <>
      <ToastStack toasts={toasts} onDismiss={dismissToast} />

      <div className="p-6 sm:p-8 max-w-7xl mx-auto">
        {/* Breadcrumb */}
        <div className="flex items-center gap-2 text-xs text-gray-400 mb-4">
          <Link href="/internal/config" className="hover:text-gray-600 transition-colors">{t.configuration}</Link>
          <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
          </svg>
          <span className="text-gray-600 font-medium">{t.subscriptionModels}</span>
        </div>

        {/* Add button */}
        <div className="flex justify-end mb-6">
          <button
            onClick={openAdd}
            className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white text-sm font-semibold px-4 py-2.5 rounded-xl transition-colors shadow-sm shrink-0"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            {t.addModelBtn}
          </button>
        </div>

        {/* Loading state */}
        {loading && (
          <div className="flex items-center justify-center py-20">
            <svg className="w-6 h-6 animate-spin text-indigo-500" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
          </div>
        )}

        {/* Models grid (mobile) */}
        {!loading && (<><div className="sm:hidden space-y-3">
          {models.map((m) => (
            <div key={m.id} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
              <div className="flex items-start justify-between gap-2 mb-2">
                <div>
                  <p className="font-semibold text-gray-900">{m.name}</p>
                  <p className="text-lg font-bold text-indigo-600 tabular-nums mt-0.5">
                    {formatMKD(m.monthlyPrice)}
                    <span className="text-xs text-gray-400 font-normal ml-1">{t.perMonth}</span>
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
                {m.expiryDate && <span>{t.expiryDateCol}: {formatExpiry(m.expiryDate)}</span>}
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
                  className="flex-1 py-1.5 rounded-lg text-xs font-medium text-indigo-600 hover:bg-indigo-50 transition-colors text-center"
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

        {/* Desktop table */}
        <div className="hidden sm:block bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50/50">
                  <th className="px-5 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">{t.modelNameCol}</th>
                  <th className="px-5 py-3.5 text-right text-xs font-semibold text-gray-500 uppercase tracking-wide">{t.monthlyPriceCol}</th>
                  <th className="px-5 py-3.5 text-center text-xs font-semibold text-gray-500 uppercase tracking-wide">{t.discountCol}</th>
                  <th className="px-5 py-3.5 text-center text-xs font-semibold text-gray-500 uppercase tracking-wide">{t.trialDaysCol}</th>
                  <th className="px-5 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">{t.expiryDateCol}</th>
                  <th className="px-5 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">{t.featuresLabel}</th>
                  <th className="px-5 py-3.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {models.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-16 text-center">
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
                          className="mt-1 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 transition-colors"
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
                  models.map((m) => (
                    <tr key={m.id} className="group hover:bg-gray-50/60 transition-colors duration-100">
                      <td className="px-5 py-4">
                        <p className="font-semibold text-gray-900">{m.name}</p>
                      </td>
                      <td className="px-5 py-4 text-right">
                        <span className="font-bold text-indigo-600 tabular-nums">{formatMKD(m.monthlyPrice)}</span>
                        <span className="text-xs text-gray-400 ml-1">{t.perMonth}</span>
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
                        <div className="flex flex-wrap gap-1 max-w-xs">
                          {m.features.slice(0, 3).map((f) => (
                            <span key={f} className="px-1.5 py-0.5 rounded bg-gray-100 text-gray-600 text-xs">
                              {f}
                            </span>
                          ))}
                          {m.features.length > 3 && (
                            <span className="px-1.5 py-0.5 rounded bg-gray-100 text-gray-400 text-xs">
                              +{m.features.length - 3}
                            </span>
                          )}
                          {m.features.length === 0 && <span className="text-gray-300 text-xs">–</span>}
                        </div>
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
        </>)}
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
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent placeholder-gray-400 transition"
                  />
                </div>

                {/* Monthly price + Discount */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">
                      {t.monthlyPriceLabel} <span className="text-red-400">*</span>
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        min={0}
                        value={form.monthlyPrice || ''}
                        onChange={(e) => setForm((f) => ({ ...f, monthlyPrice: Number(e.target.value) }))}
                        required
                        className="w-full pl-3.5 pr-14 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400">MKD</span>
                    </div>
                  </div>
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
                        onChange={(e) => setForm((f) => ({ ...f, discount: Number(e.target.value) }))}
                        className="w-full pl-3.5 pr-8 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400">%</span>
                    </div>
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
                        onChange={(e) => setForm((f) => ({ ...f, trialDays: Number(e.target.value) }))}
                        className="w-full pl-3.5 pr-8 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition"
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
                      className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition"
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
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent placeholder-gray-400 transition resize-none"
                  />
                </div>

                {/* Live preview of effective price */}
                {form.monthlyPrice > 0 && form.discount > 0 && (
                  <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-100">
                    <svg className="w-4 h-4 text-emerald-600 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z" />
                    </svg>
                    <span className="text-sm text-emerald-700">
                      Effective price:{' '}
                      <strong className="tabular-nums">
                        {formatMKD(Math.round(form.monthlyPrice * (1 - form.discount / 100)))}{t.perMonth}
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
                  disabled={saving || !form.name.trim() || !form.monthlyPrice}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors shadow-sm"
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
                className="flex-1 py-2.5 rounded-xl border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
              >
                {t.cancel ?? 'Cancel'}
              </button>
              <button
                onClick={() => confirmDelete(deleteId)}
                className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-sm font-semibold text-white transition-colors"
              >
                {t.deleteModel}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
