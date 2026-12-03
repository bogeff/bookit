'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { ErrorState } from '@bookit/ui';
import { useLanguage } from '@/contexts/LanguageContext';
import Toast, { ToastState } from '@/components/Toast';

const CITIES: { value: string; mk: string; en: string; sq: string }[] = [
  { value: 'Скопје', mk: 'Скопје', en: 'Skopje', sq: 'Shkup' },
  { value: 'Битола', mk: 'Битола', en: 'Bitola', sq: 'Manastir' },
  { value: 'Куманово', mk: 'Куманово', en: 'Kumanovo', sq: 'Kumanovë' },
  { value: 'Прилеп', mk: 'Прилеп', en: 'Prilep', sq: 'Prillep' },
  { value: 'Тетово', mk: 'Тетово', en: 'Tetovo', sq: 'Tetovë' },
  { value: 'Охрид', mk: 'Охрид', en: 'Ohrid', sq: 'Ohër' },
  { value: 'Велес', mk: 'Велес', en: 'Veles', sq: 'Velesi' },
  { value: 'Штип', mk: 'Штип', en: 'Shtip', sq: 'Shtip' },
  { value: 'Кочани', mk: 'Кочани', en: 'Kochani', sq: 'Koçani' },
  { value: 'Кавадарци', mk: 'Кавадарци', en: 'Kavadarci', sq: 'Kavadarcë' },
  { value: 'Струмица', mk: 'Струмица', en: 'Strumica', sq: 'Strumicë' },
  { value: 'Гостивар', mk: 'Гостивар', en: 'Gostivar', sq: 'Gostivar' },
  { value: 'Дебар', mk: 'Дебар', en: 'Debar', sq: 'Dibër' },
  { value: 'Кичево', mk: 'Кичево', en: 'Kichevo', sq: 'Kërçovë' },
  { value: 'Свети Николе', mk: 'Свети Николе', en: 'Sveti Nikole', sq: 'Shën Nikollë' },
  { value: 'Струга', mk: 'Струга', en: 'Struga', sq: 'Strugë' },
  { value: 'Радовиш', mk: 'Радовиш', en: 'Radovish', sq: 'Radovisht' },
  { value: 'Гевгелија', mk: 'Гевгелија', en: 'Gevgelija', sq: 'Gjevgjeli' },
  { value: 'Делчево', mk: 'Делчево', en: 'Delchevo', sq: 'Delçevë' },
  { value: 'Виница', mk: 'Виница', en: 'Vinica', sq: 'Vinicë' },
  { value: 'Неготино', mk: 'Неготино', en: 'Negotino', sq: 'Negotinë' },
  { value: 'Берово', mk: 'Берово', en: 'Berovo', sq: 'Berovë' },
  { value: 'Демир Хисар', mk: 'Демир Хисар', en: 'Demir Hisar', sq: 'Demir Hisar' },
  { value: 'Крушево', mk: 'Крушево', en: 'Krushevo', sq: 'Krushevë' },
  { value: 'Кратово', mk: 'Кратово', en: 'Kratovo', sq: 'Kratovë' },
  { value: 'Пробиштип', mk: 'Пробиштип', en: 'Probistip', sq: 'Probishtip' },
  { value: 'Валандово', mk: 'Валандово', en: 'Valandovo', sq: 'Valandovë' },
  { value: 'Богданци', mk: 'Богданци', en: 'Bogdanci', sq: 'Bogdancë' },
  { value: 'Ресен', mk: 'Ресен', en: 'Resen', sq: 'Resen' },
  { value: 'Македонска Каменица', mk: 'Македонска Каменица', en: 'Makedonska Kamenica', sq: 'Makedonska Kamenica' },
  { value: 'Македонски Брод', mk: 'Македонски Брод', en: 'Makedonski Brod', sq: 'Makedonski Brod' },
];

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

const NAME_MAX = 30;
const DESC_MAX = 250;
const SLUG_RE = /^[a-z0-9.-]+$/;

interface BusinessForm {
  name: string;
  description: string;
  address: string;
  city: string;
  phone: string;
  phone2: string;
  email: string;
  website: string;
  googleMaps: string;
  facebook: string;
  instagram: string;
  tiktok: string;
}

const PUBLIC_BASE =
  typeof window !== 'undefined'
    ? `${window.location.protocol}//${window.location.host}`
    : '';

const EMPTY_FORM: BusinessForm = {
  name: '', description: '', address: '', city: '',
  phone: '', phone2: '', email: '', website: '', googleMaps: '',
  facebook: '', instagram: '', tiktok: '',
};

export default function BusinessProfilePage() {
  const { t, lang } = useLanguage();
  const [form, setForm] = useState<BusinessForm>(EMPTY_FORM);
  const [slug, setSlug] = useState<string | null>(null);
  const [slugInput, setSlugInput] = useState('');
  const [slugError, setSlugError] = useState<string | null>(null);
  const [slugSaving, setSlugSaving] = useState(false);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  // A failed load must be distinguishable from an empty one. → IMP-41
  const [loadError, setLoadError] = useState(false);
  const [phone2Visible, setPhone2Visible] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [icalUrl, setIcalUrl] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [isOnlineBookingEnabled, setIsOnlineBookingEnabled] = useState(true);
  const [onlineBookingLoading, setOnlineBookingLoading] = useState(false);
  const logoRef = useRef<HTMLInputElement>(null);

  // Refs to always have latest state in debounce callback
  const formRef = useRef<BusinessForm>(EMPTY_FORM);
  const logoUrlRef = useRef<string | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const slugTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => { formRef.current = form; }, [form]);
  useEffect(() => { logoUrlRef.current = logoUrl; }, [logoUrl]);

  // ── Load business data on mount ──────────────────────────────────────────
  const loadAll = useCallback(() => {
    setLoading(true);
    setLoadError(false);
    return fetch('/api/client/business')
      .then((r) => r.json())
      .then((bizJson) => {
        if (bizJson.success) {
          const b = bizJson.data;
          if (b.slug) { setSlug(b.slug); setSlugInput(b.slug); }
          if (b.isOnlineBookingEnabled !== undefined) setIsOnlineBookingEnabled(b.isOnlineBookingEnabled);
          const loaded: BusinessForm = {
            name: b.name ?? '',
            description: b.description ?? '',
            address: b.address ?? '',
            city: b.city ?? '',
            phone: b.phone ?? '',
            phone2: b.phone2 ?? '',
            email: b.email ?? '',
            website: b.website ?? '',
            googleMaps: b.mapsUrl ?? '',
            facebook: b.facebook ?? '',
            instagram: b.instagram ?? '',
            tiktok: b.tiktok ?? '',
          };
          setForm(loaded);
          formRef.current = loaded;
          if (b.phone2) setPhone2Visible(true);
          if (b.logoUrl) {
            setLogoPreview(b.logoUrl);
            setLogoUrl(b.logoUrl);
            logoUrlRef.current = b.logoUrl;
          }
        }
      })
      .catch(() => setLoadError(true))
      .finally(() => setLoading(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { void loadAll(); }, [loadAll]);

  function scheduleAutosave(nextForm: BusinessForm) {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => persistForm(nextForm, logoUrlRef.current), 800);
  }

  function setField(key: string, value: string) {
    if (key === 'name' && value.length > NAME_MAX) return;
    if (key === 'description' && value.length > DESC_MAX) return;
    setForm((prev) => {
      const next = { ...prev, [key]: value };
      formRef.current = next;
      scheduleAutosave(next);
      return next;
    });
  }

  function handleSlugChange(value: string) {
    const clean = value.toLowerCase().replace(/\s+/g, '-');
    setSlugInput(clean);
    setSlugError(null);
    if (slugTimerRef.current) clearTimeout(slugTimerRef.current);
    if (!clean) return;
    if (!SLUG_RE.test(clean)) {
      setSlugError('slugInvalid');
      return;
    }
    slugTimerRef.current = setTimeout(() => persistSlug(clean), 800);
  }

  async function persistSlug(value: string) {
    setSlugSaving(true);
    setSlugError(null);
    try {
      const res = await fetch('/api/client/business', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug: value }),
      });
      const json = await res.json();
      if (!json.success) {
        const code = json.error?.code;
        setSlugError(code === 'SLUG_TAKEN' ? 'slugTaken' : 'slugSaveFailed');
        return;
      }
      setSlug(value);
      setToast({ message: t.slugSaved ?? 'URL saved', type: 'success' });
    } catch {
      setSlugError('slugSaveFailed');
    } finally {
      setSlugSaving(false);
    }
  }

  async function handleOnlineBookingToggle(enabled: boolean) {
    setOnlineBookingLoading(true);
    try {
      const res = await fetch('/api/client/business', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isOnlineBookingEnabled: enabled }),
      });
      const json = await res.json();
      if (!json.success) {
        setToast({ message: json.error?.message ?? t.saveFailed, type: 'error' });
        return;
      }
      setIsOnlineBookingEnabled(enabled);
    } catch {
      setToast({ message: t.saveFailed, type: 'error' });
    } finally {
      setOnlineBookingLoading(false);
    }
  }

  async function persistForm(currentForm: BusinessForm, currentLogoUrl: string | null) {
    setSaving(true);
    setSaved(false);
    try {
      const res = await fetch('/api/client/business', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: currentForm.name,
          description: currentForm.description,
          address: currentForm.address,
          city: currentForm.city,
          phone: currentForm.phone,
          phone2: currentForm.phone2 || '',
          email: currentForm.email,
          website: currentForm.website,
          mapsUrl: currentForm.googleMaps,
          facebook: currentForm.facebook,
          instagram: currentForm.instagram,
          tiktok: currentForm.tiktok,
          ...(currentLogoUrl ? { logoUrl: currentLogoUrl } : {}),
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

  async function handleCalendarSync() {
    if (!icalUrl.trim()) return;
    setSyncing(true);
    try {
      const res = await fetch('/api/client/business/calendar-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ icalUrl: icalUrl.trim() }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error?.message ?? 'Sync failed');
      setToast({ message: `${t.syncSuccess} (${json.data.imported})`, type: 'success' });
      setIcalUrl('');
    } catch {
      setToast({ message: t.syncFailed, type: 'error' });
    } finally {
      setSyncing(false);
    }
  }

  function handleLogoClick() {
    logoRef.current?.click();
  }

  async function handleLogoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setToast({ message: t.logoTooBig, type: 'error' });
      return;
    }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setToast({ message: t.invalidImageType, type: 'error' });
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => setLogoPreview(ev.target?.result as string);
    reader.readAsDataURL(file);

    try {
      const fd = new FormData();
      fd.append('logo', file);
      const uploadRes = await fetch(`${API_URL}/api/v1/public/upload/logo`, { method: 'POST', body: fd });
      const uploadJson = await uploadRes.json();
      if (!uploadJson.success) throw new Error();
      const url: string = uploadJson.data.url;

      const patchRes = await fetch('/api/client/business', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ logoUrl: url }),
      });
      const patchJson = await patchRes.json();
      if (!patchJson.success) throw new Error(patchJson.error?.message ?? 'Save failed');

      setLogoUrl(url);
      logoUrlRef.current = url;
      setLogoPreview(url);
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch {
      setToast({ message: t.logoUploadFailed, type: 'error' });
    }
    e.target.value = '';
  }

  const inputCls =
    'w-full rounded-lg border border-line/15 px-3 py-2 text-sm text-ink placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-brand focus:border-transparent transition-colors';
  const labelCls = 'block text-xs font-semibold text-muted uppercase tracking-wide mb-1.5';

  if (loadError) {
    return (
      <div className="p-6 sm:p-8 max-w-3xl">
        <div className="rounded-xl border border-line/15 bg-surface">
          <ErrorState
            title={t.couldNotLoadProfile ?? 'Could not load the business profile'}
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
      <div className="p-6 sm:p-8 max-w-3xl flex items-center justify-center py-24">
        <svg className="w-6 h-6 animate-spin text-accent" fill="none" viewBox="0 0 24 24">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
        </svg>
      </div>
    );
  }

  return (
    <div className="p-6 sm:p-8 max-w-3xl">
      {/* Autosave indicator */}
      <div className="flex justify-end items-center h-6 mb-8">
        {saving && (
          <span className="flex items-center gap-1.5 text-xs text-faint">
            <svg className="w-3.5 h-3.5 animate-spin" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
            </svg>
            {t.autoSaving}
          </span>
        )}
        {!saving && saved && (
          <span className="flex items-center gap-1.5 text-xs text-ok">
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
            </svg>
            {t.autoSaved}
          </span>
        )}
      </div>

      <div className="space-y-5">
        {/* Logo */}
        <div className="bg-surface rounded-xl border border-line/15 p-6">
          <div className="flex items-center justify-between mb-4">
            <p className={labelCls + ' mb-0'}>{t.logoLabel}</p>
            {slug && (
              <a
                href={`/book/${slug}`}
                target="_blank"
                rel="noopener noreferrer"
                title={t.viewPublicProfile ?? 'View public profile'}
                className="flex items-center gap-1.5 rounded-lg border border-line/15 px-3 py-1.5 text-xs font-medium text-muted hover:text-link hover:border-blue-300 transition-colors"
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                </svg>
                {t.viewPublicProfile ?? 'Preview'}
              </a>
            )}
          </div>
          <div className="flex items-center gap-5">
            <div
              className="relative w-20 h-20 rounded-xl overflow-hidden shrink-0 shadow-sm cursor-pointer group/logo"
              onClick={handleLogoClick}
              title={logoPreview ? t.changeLogo : t.uploadLogo}
            >
              {logoPreview ? (
                <img src={logoPreview} alt="logo" className="w-full h-full object-cover" onError={() => setLogoPreview(null)} />
              ) : (
                <div className="w-full h-full bg-brand flex items-center justify-center text-white font-bold text-2xl">
                  {form.name.charAt(0) || '?'}
                </div>
              )}
              <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover/logo:opacity-100 transition-opacity">
                <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
              </div>
            </div>

            <div>
              <button
                type="button"
                onClick={handleLogoClick}
                className="text-sm font-semibold text-link hover:text-link transition-colors"
              >
                {logoPreview ? t.changeLogo : t.uploadLogo}
              </button>
              <p className="mt-1 text-xs text-faint">{t.logoHint}</p>
            </div>

            <input
              ref={logoRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={handleLogoChange}
            />
          </div>
        </div>

        {/* Business info */}
        <div className="bg-surface rounded-xl border border-line/15 p-6">
          <p className={labelCls}>{t.businessInfo}</p>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-ink-2 mb-1">{t.businessName}</label>
              <input
                className={inputCls}
                value={form.name}
                maxLength={NAME_MAX}
                onChange={(e) => setField('name', e.target.value)}
              />
              <p className={`text-right text-xs mt-1 ${form.name.length >= NAME_MAX ? 'text-danger' : 'text-faint'}`}>
                {form.name.length}/{NAME_MAX}
              </p>
            </div>
            <div>
              <label className="block text-sm font-medium text-ink-2 mb-1">{t.serviceDescription}</label>
              <textarea
                className={`${inputCls} resize-none`}
                rows={3}
                maxLength={DESC_MAX}
                value={form.description}
                onChange={(e) => setField('description', e.target.value)}
              />
              <p className={`text-right text-xs mt-1 ${form.description.length >= DESC_MAX ? 'text-danger' : 'text-faint'}`}>
                {form.description.length}/{DESC_MAX}
              </p>
            </div>
          </div>
        </div>

        {/* Location */}
        <div className="bg-surface rounded-xl border border-line/15 p-6">
          <p className={labelCls}>{t.address}</p>
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2">
              <label className="block text-sm font-medium text-ink-2 mb-1">{t.address}</label>
              <input className={inputCls} value={form.address} onChange={(e) => setField('address', e.target.value)} />
            </div>
            <div>
              <label className="block text-sm font-medium text-ink-2 mb-1">{t.city}</label>
              <select
                className={inputCls}
                value={form.city}
                onChange={(e) => setField('city', e.target.value)}
              >
                <option value="">{t.selectCity}</option>
                {CITIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c[lang as 'mk' | 'en' | 'sq']}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-ink-2 mb-1">{t.labelGoogleMaps}</label>
              <input
                className={inputCls}
                value={form.googleMaps}
                onChange={(e) => setField('googleMaps', e.target.value)}
                placeholder="https://maps.google.com/..."
              />
            </div>
          </div>
        </div>

        {/* Contact */}
        <div className="bg-surface rounded-xl border border-line/15 p-6">
          <p className={labelCls}>{t.contactInfo}</p>
          <div className="space-y-4">
            {/* Phone row — same 2-col grid as email/website */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-sm font-medium text-ink-2">{t.businessPhone}</label>
                  {!phone2Visible && (
                    <button
                      type="button"
                      onClick={() => setPhone2Visible(true)}
                      className="text-xs font-semibold text-accent hover:text-link transition-colors"
                    >
                      {t.addAnotherPhone ?? '+ Add another'}
                    </button>
                  )}
                </div>
                <input
                  className={inputCls}
                  value={form.phone}
                  onChange={(e) => setField('phone', e.target.value)}
                  placeholder="+389 70 123 456"
                />
              </div>
              <div>
                {phone2Visible ? (
                  <>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-sm font-medium text-ink-2">{t.businessPhone} 2</label>
                      <button
                        type="button"
                        onClick={() => { setPhone2Visible(false); setField('phone2', ''); }}
                        className="text-xs font-semibold text-danger-2 hover:text-danger transition-colors"
                      >
                        {t.remove ?? 'Remove'}
                      </button>
                    </div>
                    <input
                      className={inputCls}
                      value={form.phone2}
                      onChange={(e) => setField('phone2', e.target.value)}
                      placeholder="+389 70 000 000"
                      autoFocus
                    />
                  </>
                ) : (
                  <div className="h-full" />
                )}
              </div>
            </div>
            {/* Email + Website side by side */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-ink-2 mb-1">{t.businessEmail}</label>
                <input
                  type="email"
                  className={inputCls}
                  value={form.email}
                  onChange={(e) => setField('email', e.target.value)}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-ink-2 mb-1">{t.labelWebsite}</label>
                <input
                  className={inputCls}
                  value={form.website}
                  onChange={(e) => setField('website', e.target.value)}
                  placeholder="https://"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Public profile URL — editable slug */}
        <div className="bg-surface rounded-xl border border-line/15 p-6">
          <div className="mb-3">
            <p className={labelCls}>{t.publicProfileUrl ?? 'Public Profile URL'}</p>
          </div>

          {/* Enable online reservations toggle */}
          <label className={`flex items-center gap-3 mb-4 cursor-pointer ${onlineBookingLoading ? 'opacity-60' : ''}`}>
            <div className="relative">
              <input
                type="checkbox"
                className="sr-only peer"
                checked={isOnlineBookingEnabled}
                disabled={onlineBookingLoading}
                onChange={(e) => handleOnlineBookingToggle(e.target.checked)}
              />
              <div className="w-10 h-6 rounded-full bg-line/10 peer-checked:bg-brand transition-colors" />
              <div className="absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-surface shadow transition-transform peer-checked:translate-x-4" />
            </div>
            <span className="text-sm font-medium text-ink-2">
              {t.enableOnlineReservations ?? 'Enable online reservations'}
            </span>
            {onlineBookingLoading && (
              <svg className="w-4 h-4 animate-spin text-faint shrink-0" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
              </svg>
            )}
          </label>

          {/* Slug input */}
          <div className={`flex items-center rounded-lg border border-line/15 overflow-hidden focus-within:ring-2 focus-within:ring-blue-500 focus-within:border-transparent ${!isOnlineBookingEnabled ? 'opacity-40 pointer-events-none' : ''}`}>
            <span className="px-3 py-2 text-sm text-faint bg-well border-r border-line/15 whitespace-nowrap shrink-0">
              {PUBLIC_BASE}/book/
            </span>
            <input
              className="flex-1 px-3 py-2 text-sm text-ink focus:outline-none bg-surface"
              value={slugInput}
              onChange={(e) => handleSlugChange(e.target.value)}
              placeholder="salon-ime-grad или babilon.mk"
              spellCheck={false}
            />
            {slugSaving && (
              <svg className="w-4 h-4 animate-spin text-faint mr-3 shrink-0" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
              </svg>
            )}
          </div>
          {slugError && (
            <p className="mt-1.5 text-xs text-danger">
              {slugError === 'slugInvalid'
                ? (t.slugInvalid ?? 'Only lowercase letters, numbers and hyphens')
                : slugError === 'slugTaken'
                  ? (t.slugTaken ?? 'This URL is already taken')
                  : (t.slugSaveFailed ?? 'Failed to save URL')}
            </p>
          )}
          {slug && !slugError && (
            <div className="mt-2 flex items-center gap-2">
              <span className="text-xs text-faint truncate">{PUBLIC_BASE}/book/{slug}</span>
              <button
                onClick={() => navigator.clipboard.writeText(`${PUBLIC_BASE}/book/${slug}`)}
                className="shrink-0 text-faint hover:text-ink-2 transition-colors"
                title="Copy link"
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                </svg>
              </button>
            </div>
          )}
        </div>

        {/* Social links */}
        <div className={`bg-surface rounded-xl border border-line/15 p-6 ${!isOnlineBookingEnabled ? 'opacity-40 pointer-events-none' : ''}`}>
          <p className={labelCls}>{t.socialLinks}</p>
          <div className="space-y-3">
            {[
              { key: 'facebook', label: t.labelFacebook, placeholder: 'https://facebook.com/...', color: 'text-link' },
              { key: 'instagram', label: t.labelInstagram, placeholder: '@yourbusiness', color: 'text-pink-500' },
              { key: 'tiktok', label: t.labelTiktok, placeholder: '@yourbusiness', color: 'text-ink' },
            ].map(({ key, label, placeholder, color }) => (
              <div key={key} className="flex items-center gap-3">
                <span className={`w-24 text-sm font-medium shrink-0 ${color}`}>{label}</span>
                <input
                  className={inputCls}
                  value={(form as unknown as Record<string, string>)[key]}
                  onChange={(e) => setField(key, e.target.value)}
                  placeholder={placeholder}
                />
              </div>
            ))}
          </div>
        </div>

        {/* Calendar Sync */}
        <div className="bg-surface rounded-xl border border-line/15 p-6">
          <p className={labelCls}>{t.calendarSync}</p>
          <p className="text-xs text-muted mb-3 mt-1">{t.calendarSyncDesc}</p>
          <div className="flex gap-2">
            <input
              className={`${inputCls} flex-1`}
              value={icalUrl}
              onChange={(e) => setIcalUrl(e.target.value)}
              placeholder={t.icalUrlPlaceholder}
            />
            <button
              onClick={handleCalendarSync}
              disabled={syncing || !icalUrl.trim()}
              className="shrink-0 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand/90 disabled:opacity-50 transition-colors"
            >
              {syncing ? '...' : t.syncNow}
            </button>
          </div>
        </div>
      </div>

      {toast && <Toast {...toast} onClose={() => setToast(null)} />}
    </div>
  );
}
