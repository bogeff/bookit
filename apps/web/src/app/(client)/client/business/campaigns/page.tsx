'use client';

import { useLanguage } from '@/contexts/LanguageContext';

export default function CampaignsPage() {
  const { t } = useLanguage();
  return (
    <div className="p-6 sm:p-8 max-w-4xl">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900">{t.promotionalCampaigns}</h1>
      </div>
      <div className="bg-white rounded-xl border border-gray-200 flex flex-col items-center justify-center py-24 text-center px-8">
        <div className="w-16 h-16 rounded-2xl bg-orange-50 flex items-center justify-center mb-5">
          <svg className="w-8 h-8 text-orange-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M11 5.882V19.24a1.76 1.76 0 01-3.417.592l-2.147-6.15M18 13a3 3 0 100-6M5.436 13.683A4.001 4.001 0 017 6h1.832c4.1 0 7.625-1.234 9.168-3v14c-1.543-1.766-5.067-3-9.168-3H7a3.988 3.988 0 01-1.564-.317z" />
          </svg>
        </div>
        <h2 className="text-lg font-semibold text-gray-900">{t.comingSoon}</h2>
        <p className="mt-2 text-sm text-gray-500 max-w-sm">{t.comingSoonDesc}</p>
      </div>
    </div>
  );
}
