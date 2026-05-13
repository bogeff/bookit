'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { useLanguage } from '@/contexts/LanguageContext';

interface HomepageConfig {
  showPricing: boolean;
  showSearchAndBusinesses: boolean;
  maxBusinessesShown: number;
}

const DEFAULTS: HomepageConfig = {
  showPricing: true,
  showSearchAndBusinesses: true,
  maxBusinessesShown: 12,
};

const STORAGE_KEY = 'bookit_homepage_config';

export default function HomepageConfigPage() {
  const { t } = useLanguage();
  const [config, setConfig] = useState<HomepageConfig>(DEFAULTS);
  const [saving, setSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<string | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    // Try to load from API first, fall back to localStorage
    fetch('/api/v1/internal/config/homepage')
      .then((r) => r.json())
      .then((json) => {
        if (json.success && json.data) setConfig(json.data);
        else throw new Error();
      })
      .catch(() => {
        const stored = localStorage.getItem(STORAGE_KEY);
        if (stored) {
          try { setConfig(JSON.parse(stored)); } catch {}
        }
      });
  }, []);

  const persist = useCallback((newConfig: HomepageConfig) => {
    setSaving(true);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(newConfig));

    fetch('/api/v1/internal/config/homepage', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newConfig),
    })
      .catch(() => {})
      .finally(() => {
        setSaving(false);
        setLastSaved(new Date().toLocaleTimeString());
      });
  }, []);

  function updateField<K extends keyof HomepageConfig>(key: K, value: HomepageConfig[K]) {
    const newConfig = { ...config, [key]: value };
    setConfig(newConfig);

    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => persist(newConfig), 600);
  }

  return (
    <div className="p-6 sm:p-8 max-w-7xl mx-auto">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-xs text-gray-400 mb-6">
        <Link href="/internal/config" className="hover:text-gray-600 transition-colors">{t.configuration}</Link>
        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
        </svg>
        <span className="text-gray-600 font-medium">{t.homepage ?? 'Homepage'}</span>
      </div>

      {/* Config cards */}
      <div className="space-y-4 max-w-2xl">
        {/* Show pricing */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 flex items-center justify-between gap-4">
          <div>
            <p className="font-medium text-gray-900">{t.showPricingLabel ?? 'Show pricing section'}</p>
            <p className="text-sm text-gray-500 mt-0.5">{t.showPricingDesc ?? 'Display pricing plans on the public homepage'}</p>
          </div>
          <button
            onClick={() => updateField('showPricing', !config.showPricing)}
            className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${config.showPricing ? 'bg-indigo-600' : 'bg-gray-200'}`}
          >
            <span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${config.showPricing ? 'translate-x-5' : ''}`} />
          </button>
        </div>

        {/* Show search & businesses */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 flex items-center justify-between gap-4">
          <div>
            <p className="font-medium text-gray-900">{t.showSearchLabel ?? 'Show search & businesses'}</p>
            <p className="text-sm text-gray-500 mt-0.5">{t.showSearchDesc ?? 'Display the search bar and business listings'}</p>
          </div>
          <button
            onClick={() => updateField('showSearchAndBusinesses', !config.showSearchAndBusinesses)}
            className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${config.showSearchAndBusinesses ? 'bg-indigo-600' : 'bg-gray-200'}`}
          >
            <span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${config.showSearchAndBusinesses ? 'translate-x-5' : ''}`} />
          </button>
        </div>

        {/* Max businesses shown */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 flex items-center justify-between gap-4">
          <div>
            <p className="font-medium text-gray-900">{t.maxBusinessesLabel ?? 'Max businesses shown'}</p>
            <p className="text-sm text-gray-500 mt-0.5">{t.maxBusinessesDesc ?? 'Limit the number of businesses displayed'}</p>
          </div>
          <input
            type="number"
            min={1}
            max={50}
            value={config.maxBusinessesShown}
            onChange={(e) => updateField('maxBusinessesShown', Math.max(1, Math.min(50, Number(e.target.value))))}
            className="w-20 px-3 py-2 rounded-xl border border-gray-200 text-sm text-center focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
          />
        </div>
      </div>

      {/* Auto-save indicator */}
      <div className="mt-6 flex items-center gap-2 text-xs text-gray-400">
        {saving ? (
          <>
            <div className="h-3 w-3 animate-spin rounded-full border border-indigo-400 border-t-transparent" />
            <span>{t.saving ?? 'Saving...'}</span>
          </>
        ) : lastSaved ? (
          <>
            <svg className="w-3 h-3 text-emerald-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
            <span>{t.autoSaved ?? 'Auto-saved'} {lastSaved}</span>
          </>
        ) : null}
      </div>
    </div>
  );
}
