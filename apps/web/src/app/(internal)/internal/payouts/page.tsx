'use client';

import { useState, useEffect, useCallback } from 'react';
import { useLanguage } from '@/contexts/LanguageContext';

interface PayoutItem {
  id: string;
  businessName: string;
  periodFrom: string;
  periodTo: string;
  depositsCollected: number;
  subscriptionFee: number;
  amountSent: number;
  status: 'pending' | 'completed';
  notes: string | null;
  createdAt: string;
}

interface BusinessOption {
  id: string;
  name: string;
  city: string | null;
}

interface DepositSummary {
  depositsCollected: number;
  subscriptionMonthlyFee: number | null;
  subscriptionPlan: string | null;
  subscriptionStatus: string | null;
}

interface AddPayoutForm {
  businessId: string;
  periodFrom: string;
  periodTo: string;
  depositsCollected: string;
  subscriptionFee: string;
  notes: string;
}

const EMPTY_FORM: AddPayoutForm = {
  businessId: '',
  periodFrom: '',
  periodTo: '',
  depositsCollected: '',
  subscriptionFee: '',
  notes: '',
};

function formatMKD(n: number) {
  return `${n.toLocaleString()} MKD`;
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function StatusPill({ status, t }: { status: 'pending' | 'completed'; t: Record<string, string> }) {
  return status === 'completed' ? (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-xs font-medium">
      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block" />
      {t.payoutStatusCompleted}
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 text-xs font-medium">
      <span className="w-1.5 h-1.5 rounded-full bg-amber-400 inline-block" />
      {t.payoutStatusPending}
    </span>
  );
}

export default function PayoutsPage() {
  const { t } = useLanguage();

  const [payouts, setPayouts] = useState<PayoutItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<AddPayoutForm>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [toast, setToast] = useState('');

  // Business selector state
  const [businesses, setBusinesses] = useState<BusinessOption[]>([]);
  const [loadingBusinesses, setLoadingBusinesses] = useState(false);
  const [calculatingDeposits, setCalculatingDeposits] = useState(false);
  const [depositSummary, setDepositSummary] = useState<DepositSummary | null>(null);

  // Load payouts
  useEffect(() => {
    fetch('/api/v1/internal/payouts')
      .then((r) => r.json())
      .then((d) => setPayouts(d.items ?? []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  // Load active businesses when modal opens
  useEffect(() => {
    if (!modalOpen) return;
    setLoadingBusinesses(true);
    fetch('/api/v1/internal/businesses?status=approved')
      .then((r) => r.json())
      .then((d) => {
        const items: BusinessOption[] = (d.data?.items ?? d.items ?? []).map(
          (b: { id: string; name: string; city: string | null }) => ({
            id: b.id,
            name: b.name,
            city: b.city,
          })
        );
        setBusinesses(items);
      })
      .catch(() => setBusinesses([]))
      .finally(() => setLoadingBusinesses(false));
  }, [modalOpen]);

  // Auto-calculate deposits when business + period are both set
  const fetchDepositSummary = useCallback(
    async (businessId: string, from: string, to: string) => {
      if (!businessId || !from || !to) return;
      setCalculatingDeposits(true);
      setDepositSummary(null);
      try {
        const res = await fetch(
          `/api/v1/internal/businesses/${businessId}/deposit-summary?from=${from}&to=${to}`
        );
        const json = await res.json();
        if (json.success && json.data) {
          const summary: DepositSummary = json.data;
          setDepositSummary(summary);
          setForm((f) => ({
            ...f,
            depositsCollected: String(summary.depositsCollected),
            subscriptionFee:
              summary.subscriptionMonthlyFee !== null
                ? String(summary.subscriptionMonthlyFee)
                : f.subscriptionFee,
          }));
        }
      } catch {
        // silently fail — fields remain editable
      } finally {
        setCalculatingDeposits(false);
      }
    },
    []
  );

  // Trigger auto-calc whenever business or period changes
  useEffect(() => {
    if (form.businessId && form.periodFrom && form.periodTo) {
      fetchDepositSummary(form.businessId, form.periodFrom, form.periodTo);
    }
  }, [form.businessId, form.periodFrom, form.periodTo, fetchDepositSummary]);

  const amountToSend =
    Number(form.depositsCollected || 0) - Number(form.subscriptionFee || 0);

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target;
    setSaveError('');
    if (name === 'businessId') {
      // Reset auto-calculated amounts when business changes
      setDepositSummary(null);
      setForm((f) => ({ ...f, businessId: value, depositsCollected: '', subscriptionFee: '' }));
    } else {
      setForm((f) => ({ ...f, [name]: value }));
    }
  };

  function openModal() {
    setModalOpen(true);
    setSaveError('');
    setForm(EMPTY_FORM);
    setDepositSummary(null);
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.businessId || !form.periodFrom || !form.periodTo) {
      setSaveError(t.payoutFillRequired ?? 'Please fill in all required fields.');
      return;
    }
    if (Number(form.depositsCollected) < 0 || Number(form.subscriptionFee) < 0) {
      setSaveError(t.amountsNotNegative ?? 'Amounts cannot be negative.');
      return;
    }
    setSaving(true);
    setSaveError('');
    try {
      const res = await fetch('/api/v1/internal/payouts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessId: form.businessId,
          periodFrom: form.periodFrom,
          periodTo: form.periodTo,
          depositsCollected: Number(form.depositsCollected) || 0,
          subscriptionFee: Number(form.subscriptionFee) || 0,
          amountSent: Math.max(0, amountToSend),
          notes: form.notes || null,
        }),
      });
      if (!res.ok) throw new Error('Failed');
      const created: PayoutItem = await res.json();
      setPayouts((p) => [created, ...p]);
      setModalOpen(false);
      setForm(EMPTY_FORM);
      setToast(t.payoutAdded ?? 'Payout recorded successfully.');
      setTimeout(() => setToast(''), 3500);
    } catch {
      setSaveError(t.payoutFailed ?? 'Failed to record payout. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const totals = payouts.reduce(
    (acc, p) => ({
      deposits: acc.deposits + p.depositsCollected,
      fees: acc.fees + p.subscriptionFee,
      sent: acc.sent + p.amountSent,
    }),
    { deposits: 0, fees: 0, sent: 0 }
  );

  const selectedBusiness = businesses.find((b) => b.id === form.businessId);

  return (
    <div className="p-6 sm:p-8 max-w-7xl mx-auto">
      {/* Toast */}
      {toast && (
        <div className="fixed top-4 right-4 z-50 flex items-center gap-2 bg-gray-900 text-white text-sm font-medium px-4 py-3 rounded-xl shadow-lg">
          <svg className="w-4 h-4 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
          {toast}
        </div>
      )}

      {/* Page header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{t.payouts}</h1>
          <p className="mt-0.5 text-sm text-gray-500">{t.payoutsDesc}</p>
        </div>
        <button
          onClick={openModal}
          className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold px-4 py-2.5 rounded-xl transition-colors shadow-sm"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          {t.addPayout}
        </button>
      </div>

      {/* Summary stats */}
      {payouts.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
          {[
            { label: t.totalDepositsCollectedLabel, value: formatMKD(totals.deposits), icon: '💰', bg: 'bg-blue-50', text: 'text-blue-700' },
            { label: t.totalSubscriptionFeesLabel, value: formatMKD(totals.fees), icon: '🏷️', bg: 'bg-amber-50', text: 'text-amber-700' },
            { label: t.totalSentToBusinessesLabel, value: formatMKD(totals.sent), icon: '✅', bg: 'bg-emerald-50', text: 'text-emerald-700' },
          ].map((s) => (
            <div key={s.label} className={`${s.bg} rounded-2xl p-4 flex items-center gap-3`}>
              <span className="text-2xl">{s.icon}</span>
              <div>
                <p className={`text-lg font-bold tabular-nums ${s.text}`}>{s.value}</p>
                <p className={`text-xs font-medium ${s.text} opacity-75`}>{s.label}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Table */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-16 gap-3 text-gray-400 text-sm">
            <svg className="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            {t.loadingLabel}
          </div>
        ) : payouts.length === 0 ? (
          <div className="py-16 text-center">
            <div className="w-14 h-14 rounded-2xl bg-gray-100 flex items-center justify-center mx-auto mb-4">
              <svg className="w-7 h-7 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <p className="text-sm font-medium text-gray-500">{t.noPayoutsYet}</p>
            <p className="text-xs text-gray-400 mt-1">{t.noPayoutsDesc}</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50/50">
                  <th className="px-5 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">{t.businessCol}</th>
                  <th className="px-5 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">{t.periodCol}</th>
                  <th className="px-5 py-3.5 text-right text-xs font-semibold text-gray-500 uppercase tracking-wide">{t.depositsCollectedTitle}</th>
                  <th className="px-5 py-3.5 text-right text-xs font-semibold text-gray-500 uppercase tracking-wide">{t.subFeeCol}</th>
                  <th className="px-5 py-3.5 text-right text-xs font-semibold text-gray-500 uppercase tracking-wide">{t.sentCol}</th>
                  <th className="px-5 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">{t.statusCol}</th>
                  <th className="px-5 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">{t.dateCol}</th>
                  <th className="px-5 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">{t.payoutNotes}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {payouts.map((p) => (
                  <tr key={p.id} className="hover:bg-gray-50/60 transition-colors duration-100">
                    <td className="px-5 py-4 font-medium text-gray-900 whitespace-nowrap">{p.businessName}</td>
                    <td className="px-5 py-4 text-gray-500 whitespace-nowrap text-xs tabular-nums">
                      {formatDate(p.periodFrom)} – {formatDate(p.periodTo)}
                    </td>
                    <td className="px-5 py-4 text-right tabular-nums text-gray-700 font-medium">
                      {formatMKD(p.depositsCollected)}
                    </td>
                    <td className="px-5 py-4 text-right tabular-nums text-red-500 font-medium">
                      -{formatMKD(p.subscriptionFee)}
                    </td>
                    <td className="px-5 py-4 text-right tabular-nums text-emerald-700 font-semibold">
                      {formatMKD(p.amountSent)}
                    </td>
                    <td className="px-5 py-4">
                      <StatusPill status={p.status} t={t} />
                    </td>
                    <td className="px-5 py-4 text-gray-400 text-xs whitespace-nowrap">
                      {formatDate(p.createdAt)}
                    </td>
                    <td className="px-5 py-4 text-gray-400 text-xs max-w-[180px] truncate">
                      {p.notes ?? '–'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ── Add Payout Modal ── */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            aria-label="Close"
            onClick={() => setModalOpen(false)}
            className="absolute inset-0 bg-black/40 backdrop-blur-sm"
          />

          <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl ring-1 ring-gray-200 overflow-hidden">
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
              <h2 className="text-base font-semibold text-gray-900">{t.addPayoutTitle}</h2>
              <button
                onClick={() => setModalOpen(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="px-6 py-5 space-y-4 max-h-[70vh] overflow-y-auto">

                {/* ── Business dropdown ── */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">
                    {t.businessCol} <span className="text-red-400">*</span>
                  </label>
                  {loadingBusinesses ? (
                    <div className="flex items-center gap-2 h-11 px-3.5 rounded-xl border border-gray-200 bg-gray-50 text-sm text-gray-400">
                      <svg className="w-4 h-4 animate-spin shrink-0" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                      </svg>
                      {t.loadingLabel}
                    </div>
                  ) : (
                    <select
                      name="businessId"
                      value={form.businessId}
                      onChange={handleChange}
                      required
                      className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                    >
                      <option value="">{t.selectBusinessPlaceholder}</option>
                      {businesses.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}{b.city ? ` — ${b.city}` : ''}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {/* ── Period ── */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">
                      {t.fromLabel} <span className="text-red-400">*</span>
                    </label>
                    <input
                      type="date"
                      name="periodFrom"
                      value={form.periodFrom}
                      onChange={handleChange}
                      required
                      className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">
                      {t.toLabel} <span className="text-red-400">*</span>
                    </label>
                    <input
                      type="date"
                      name="periodTo"
                      value={form.periodTo}
                      onChange={handleChange}
                      required
                      className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                    />
                  </div>
                </div>

                {/* ── Auto-calculation indicator ── */}
                {form.businessId && form.periodFrom && form.periodTo && (
                  <div className={`flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-medium ${
                    calculatingDeposits
                      ? 'bg-blue-50 text-blue-600'
                      : depositSummary
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-gray-50 text-gray-500'
                  }`}>
                    {calculatingDeposits ? (
                      <>
                        <svg className="w-3.5 h-3.5 animate-spin shrink-0" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                        </svg>
                        {t.loadingLabel}
                      </>
                    ) : depositSummary ? (
                      <>
                        <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                        </svg>
                        {t.depositAutoCalculatedNote}
                        {depositSummary.subscriptionPlan && (
                          <span className="ml-1 opacity-75">· {depositSummary.subscriptionPlan}</span>
                        )}
                      </>
                    ) : (
                      <>
                        <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        {selectedBusiness?.name}
                      </>
                    )}
                  </div>
                )}

                {/* ── Amounts ── */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">
                      {t.depositsCollectedField}
                    </label>
                    <input
                      type="number"
                      name="depositsCollected"
                      value={form.depositsCollected}
                      onChange={handleChange}
                      min="0"
                      placeholder="0"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent placeholder-gray-400 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">
                      {t.subscriptionFeeField}
                    </label>
                    <input
                      type="number"
                      name="subscriptionFee"
                      value={form.subscriptionFee}
                      onChange={handleChange}
                      min="0"
                      placeholder="0"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent placeholder-gray-400 tabular-nums"
                    />
                  </div>
                </div>

                {/* ── Calculated net ── */}
                <div className="flex items-center justify-between rounded-xl bg-gray-50 border border-gray-100 px-4 py-3">
                  <span className="text-sm font-medium text-gray-600">{t.amountToSendLabel}</span>
                  <span className={`text-base font-bold tabular-nums ${amountToSend < 0 ? 'text-red-500' : 'text-emerald-700'}`}>
                    {formatMKD(Math.max(0, amountToSend))}
                  </span>
                </div>

                {/* ── Notes ── */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">
                    {t.notesOptionalField}
                  </label>
                  <textarea
                    name="notes"
                    value={form.notes}
                    onChange={handleChange}
                    rows={2}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent placeholder-gray-400 resize-none"
                  />
                </div>

                {saveError && (
                  <div className="flex items-center gap-2 rounded-lg bg-red-50 border border-red-100 px-3.5 py-2.5 text-sm text-red-600">
                    <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    {saveError}
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="px-6 py-4 bg-gray-50 border-t border-gray-100 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="text-sm text-gray-500 hover:text-gray-700 transition-colors"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={saving || !form.businessId}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors shadow-sm"
                >
                  {saving ? (
                    <>
                      <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                      </svg>
                      {t.loadingLabel}
                    </>
                  ) : (
                    t.recordPayoutBtn
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
