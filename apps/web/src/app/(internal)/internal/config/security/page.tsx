'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useLanguage } from '@/contexts/LanguageContext';

type Toast = { msg: string; ok: boolean };

export default function SecurityConfigPage() {
  const { t } = useLanguage();

  const [trustDays, setTrustDays] = useState<number>(14);
  const [inputDays, setInputDays] = useState<string>('14');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);

  useEffect(() => {
    fetch('/api/v1/internal/config/platform')
      .then((r) => r.json())
      .then((json) => {
        const days = json?.data?.twoFaTrustDays ?? 14;
        setTrustDays(days);
        setInputDays(String(days));
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  function showToast(msg: string, ok: boolean) {
    setToast({ msg, ok });
    setTimeout(() => setToast(null), 3000);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const days = parseInt(inputDays, 10);
    if (isNaN(days) || days < 1 || days > 365) return;

    setSaving(true);
    try {
      const res = await fetch('/api/v1/internal/config/platform', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ twoFaTrustDays: days }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setTrustDays(days);
        showToast(t.savedSuccessfully ?? 'Saved successfully', true);
      } else {
        throw new Error(json.error?.message);
      }
    } catch {
      showToast(t.saveFailed ?? 'Failed to save', false);
    } finally {
      setSaving(false);
    }
  }

  const hasChanges = !isNaN(parseInt(inputDays, 10)) && parseInt(inputDays, 10) !== trustDays;

  return (
    <div className="p-6 sm:p-8 max-w-3xl mx-auto">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-xs text-gray-400 mb-6">
        <Link href="/internal/config" className="hover:text-gray-600 transition-colors">
          {t.configuration}
        </Link>
        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
        </svg>
        <span className="text-gray-600 font-medium">{t.security ?? 'Security'}</span>
      </div>

      {loading ? (
        <div className="space-y-4">
          {[...Array(2)].map((_, i) => (
            <div key={i} className="h-24 bg-gray-100 rounded-2xl animate-pulse" />
          ))}
        </div>
      ) : (
        <form onSubmit={handleSave} className="space-y-6">
          {/* 2FA Trusted Device section */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
            <div className="px-6 py-5 border-b border-gray-50">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-blue-50 flex items-center justify-center">
                  <svg className="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8}
                      d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z"
                    />
                  </svg>
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-gray-900">
                    {t.twoFactorAuth ?? 'Two-factor authentication'}
                  </h2>
                  <p className="text-xs text-gray-400 mt-0.5">
                    {t.trustedDeviceDesc ?? 'How long a device is trusted after the user checks "Trust this device"'}
                  </p>
                </div>
              </div>
            </div>

            <div className="px-6 py-5">
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                {t.trustedDeviceDays ?? 'Trusted device duration (days)'}
              </label>
              <div className="flex items-center gap-3">
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={inputDays}
                  onChange={(e) => setInputDays(e.target.value)}
                  className="w-32 px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#E80819] focus:border-transparent"
                />
                <span className="text-sm text-gray-500">
                  {t.days ?? 'days'} (1–365)
                </span>
              </div>
              <p className="mt-2 text-xs text-gray-400">
                {t.trustedDeviceHint ?? 'When a client logs in with 2FA and checks "Trust this device", they will not be asked for a code again for this many days.'}
              </p>
            </div>
          </div>

          {/* Save button */}
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving || !hasChanges}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#E80819] hover:bg-[#cc0614] disabled:opacity-50 text-white text-sm font-semibold transition-colors shadow-sm"
            >
              {saving && (
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
              )}
              {t.saveChanges ?? 'Save changes'}
            </button>
          </div>
        </form>
      )}

      {toast && (
        <div className={`fixed bottom-6 right-6 z-[100] flex items-center gap-2 px-4 py-3 rounded-xl shadow-lg text-sm font-medium ${
          toast.ok ? 'bg-emerald-600 text-white' : 'bg-red-600 text-white'
        }`}>
          {toast.msg}
        </div>
      )}
    </div>
  );
}
