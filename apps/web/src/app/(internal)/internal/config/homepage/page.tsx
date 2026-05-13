'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useLanguage } from '@/contexts/LanguageContext';

type Toast = { id: number; msg: string; ok: boolean };

const LS_KEY = 'bookit_homepage_settings';

interface HomepageSettings {
  showPricing: boolean;
  showSearch: boolean;
  maxBusinesses: number;
}

const DEFAULTS: HomepageSettings = {
  showPricing: true,
  showSearch: true,
  maxBusinesses: 20,
};

function loadSettings(): HomepageSettings {
  if (typeof window === 'undefined') return { ...DEFAULTS };
  try {
    const s = localStorage.getItem(LS_KEY);
    if (s) return { ...DEFAULTS, ...JSON.parse(s) };
  } catch { /* ignore */ }
  return { ...DEFAULTS };
}

function Toggle({ enabled, onChange }: { enabled: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!enabled)}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 ${
        enabled ? 'bg-indigo-600' : 'bg-gray-200'
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow ring-0 transition-transform duration-200 ease-in-out ${
          enabled ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  );
}

export default function HomepageVisibilityPage() {
  const { t } = useLanguage();
  const [settings, setSettings] = useState<HomepageSettings>(loadSettings);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [saving, setSaving] = useState(false);

  function showToast(msg: string, ok: boolean) {
    const id = Date.now();
    setToasts((prev) => [...prev, { id, msg, ok }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 3500);
  }

  function update<K extends keyof HomepageSettings>(key: K, value: HomepageSettings[K]) {
    setSettings((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSave() {
    setSaving(true);
    await new Promise((r) => setTimeout(r, 300));
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(settings));
      showToast(t.settingsSaved ?? 'Settings saved.', true);
    } catch {
      showToast('Failed to save settings.', false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      {/* Toasts */}
      <div className="fixed bottom-6 right-6 z-[100] flex flex-col gap-2 pointer-events-none">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`flex items-center gap-2 px-4 py-3 rounded-xl shadow-lg text-sm font-medium pointer-events-auto ${
              toast.ok ? 'bg-emerald-600 text-white' : 'bg-red-600 text-white'
            }`}
          >
            {toast.ok ? (
              <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
            ) : (
              <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            )}
            {toast.msg}
          </div>
        ))}
      </div>

      <div className="p-6 sm:p-8">
        {/* Breadcrumb */}
        <div className="flex items-center gap-2 text-xs text-gray-400 mb-4">
          <Link href="/internal/config" className="hover:text-gray-600 transition-colors">{t.configuration}</Link>
          <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
          </svg>
          <span className="text-gray-600 font-medium">{t.homepageVisibility}</span>
        </div>

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{t.homepageVisibility}</h1>
            <p className="mt-0.5 text-sm text-gray-500">{t.homepageVisibilityDesc}</p>
          </div>
          <button
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-semibold px-5 py-2.5 rounded-xl transition-colors shadow-sm shrink-0"
          >
            {saving ? (
              <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
            ) : (
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
            )}
            {t.save ?? 'Save'}
          </button>
        </div>

        {/* Settings cards */}
        <div className="space-y-4 max-w-2xl">
          {/* Pricing section toggle */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="font-medium text-gray-900">{t.showPricingSection}</p>
                <p className="text-sm text-gray-500 mt-0.5">{t.showPricingDesc}</p>
              </div>
              <Toggle enabled={settings.showPricing} onChange={(v) => update('showPricing', v)} />
            </div>
          </div>

          {/* Search & businesses toggle */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="font-medium text-gray-900">{t.showSearchSection}</p>
                <p className="text-sm text-gray-500 mt-0.5">{t.showSearchDesc}</p>
              </div>
              <Toggle enabled={settings.showSearch} onChange={(v) => update('showSearch', v)} />
            </div>

            {/* Max businesses count — only shown when search is enabled */}
            {settings.showSearch && (
              <div className="mt-4 pt-4 border-t border-gray-100">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-gray-700">{t.maxBusinessesShown}</p>
                    <p className="text-xs text-gray-400 mt-0.5">{t.maxBusinessesShownDesc}</p>
                  </div>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={settings.maxBusinesses}
                    onChange={(e) => update('maxBusinesses', Math.max(1, Math.min(100, Number(e.target.value) || 1)))}
                    className="w-20 px-3 py-2 rounded-xl border border-gray-200 text-sm text-center focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
