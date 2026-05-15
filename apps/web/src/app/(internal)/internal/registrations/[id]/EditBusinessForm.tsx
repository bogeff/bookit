"use client";

import { useEffect, useRef, useState } from "react";
import { BusinessStatusBadge } from "@bookit/ui";
import type { BusinessStatus } from "@bookit/types";
import { useLanguage } from "@/contexts/LanguageContext";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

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

const DESC_MAX = 250;
const SLUG_RE = /^[a-z0-9.-]+$/;

const INPUT_CLS =
  "w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-colors";
const LABEL_CLS = "block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-1.5";

interface BusinessDetail {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  address: string | null;
  city: string | null;
  phone: string | null;
  phone2: string | null;
  email: string | null;
  ebms: string | null;
  edbs: string | null;
  website: string | null;
  mapsUrl: string | null;
  facebook: string | null;
  instagram: string | null;
  tiktok: string | null;
  logoUrl: string | null;
  status: BusinessStatus;
  createdAt: string;
  owner: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    createdAt: string;
  };
  subscription?: {
    id: string;
    plan: string;
    status: string;
    monthlyFee: number;
    startDate: string;
    trialEndDate: string | null;
    subscriptionModel?: {
      id: string;
      name: string;
      monthlyPrice: number;
      trialDays: number;
      features: string[];
    } | null;
  } | null;
}

export function EditBusinessForm({ business }: { business: BusinessDetail }) {
  const { t, lang } = useLanguage();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const slugTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [form, setForm] = useState({
    name: business.name ?? "",
    description: business.description ?? "",
    address: business.address ?? "",
    city: business.city ?? "",
    phone: business.phone ?? "",
    phone2: business.phone2 ?? "",
    email: business.email ?? "",
    website: business.website ?? "",
    mapsUrl: business.mapsUrl ?? "",
    facebook: business.facebook ?? "",
    instagram: business.instagram ?? "",
    tiktok: business.tiktok ?? "",
    ebms: business.ebms ?? "",
    edbs: business.edbs ?? "",
    logoUrl: business.logoUrl,
  });

  const [status, setStatus] = useState<BusinessStatus>(business.status);
  const [slugInput, setSlugInput] = useState(business.slug ?? "");
  const [slugError, setSlugError] = useState<string | null>(null);
  const [slugSaving, setSlugSaving] = useState(false);
  const [phone2Visible, setPhone2Visible] = useState(!!business.phone2);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [statusLoading, setStatusLoading] = useState<string | null>(null);
  const [logoUploading, setLogoUploading] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [currentSub, setCurrentSub] = useState(business.subscription ?? null);
  const [availablePlans, setAvailablePlans] = useState<{ id: string; name: string; monthlyPrice: number; trialDays: number; features: string[] }[]>([]);
  const [changingPlan, setChangingPlan] = useState(false);
  const [showPlanPicker, setShowPlanPicker] = useState(false);

  const formRef = useRef(form);
  useEffect(() => { formRef.current = form; }, [form]);

  useEffect(() => {
    fetch(`${API_URL}/api/v1/public/subscription-models`)
      .then((r) => r.json())
      .then((j) => { if (j.success) setAvailablePlans(j.data); })
      .catch(() => {});
  }, []);

  async function handleChangePlan(planId: string) {
    setChangingPlan(true);
    try {
      const token = document.cookie.match(/(?:^|;\s*)token=([^;]*)/)?.[1];
      const res = await fetch(`${API_URL}/api/v1/internal/registrations/${business.id}/subscription`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ subscriptionModelId: planId }),
      });
      const json = await res.json();
      if (json.success) {
        setCurrentSub(json.data);
        setShowPlanPicker(false);
      }
    } catch { /* ignore */ } finally {
      setChangingPlan(false);
    }
  }

  const PUBLIC_BASE =
    typeof window !== "undefined" ? `${window.location.protocol}//${window.location.host}` : "";

  // ── Autosave ──────────────────────────────────────────────────────────────
  function scheduleAutosave(nextForm: typeof form) {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => persistForm(nextForm), 800);
  }

  function setField(key: string, value: string) {
    if (key === "description" && value.length > DESC_MAX) return;
    setForm((prev) => {
      const next = { ...prev, [key]: value };
      formRef.current = next;
      scheduleAutosave(next);
      return next;
    });
  }

  async function persistForm(currentForm: typeof form) {
    setSaving(true);
    setSaved(false);
    try {
      const res = await fetch(`/api/internal/businesses/${business.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: currentForm.name || null,
          description: currentForm.description || null,
          address: currentForm.address || null,
          city: currentForm.city || null,
          phone: currentForm.phone || null,
          phone2: currentForm.phone2 || null,
          email: currentForm.email || null,
          website: currentForm.website || null,
          mapsUrl: currentForm.mapsUrl || null,
          facebook: currentForm.facebook || null,
          instagram: currentForm.instagram || null,
          tiktok: currentForm.tiktok || null,
          ebms: currentForm.ebms || null,
          edbs: currentForm.edbs || null,
          logoUrl: currentForm.logoUrl,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setMessage({ type: "error", text: json.error?.message ?? t.saveFailed });
        return;
      }
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch {
      setMessage({ type: "error", text: t.saveFailed });
    } finally {
      setSaving(false);
    }
  }

  // ── Slug ──────────────────────────────────────────────────────────────────
  function handleSlugChange(value: string) {
    const clean = value.toLowerCase().replace(/\s+/g, "-");
    setSlugInput(clean);
    setSlugError(null);
    if (slugTimerRef.current) clearTimeout(slugTimerRef.current);
    if (!clean) return;
    if (!SLUG_RE.test(clean)) { setSlugError("slugInvalid"); return; }
    slugTimerRef.current = setTimeout(() => persistSlug(clean), 800);
  }

  async function persistSlug(value: string) {
    setSlugSaving(true);
    setSlugError(null);
    try {
      const res = await fetch(`/api/internal/businesses/${business.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: value }),
      });
      const json = await res.json();
      if (!json.success) {
        const code = json.error?.code;
        setSlugError(code === "SLUG_TAKEN" ? "slugTaken" : "slugSaveFailed");
        return;
      }
      setMessage({ type: "success", text: t.slugSaved ?? "URL saved" });
    } catch {
      setSlugError("slugSaveFailed");
    } finally {
      setSlugSaving(false);
    }
  }

  // ── Logo ──────────────────────────────────────────────────────────────────
  async function handleLogoSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const allowed = ["image/jpeg", "image/png", "image/webp", "image/gif"];
    if (!allowed.includes(file.type)) { setMessage({ type: "error", text: t.invalidImageType }); return; }
    if (file.size > 2 * 1024 * 1024) { setMessage({ type: "error", text: t.logoTooBig }); return; }
    setLogoUploading(true);
    setMessage(null);
    try {
      const fd = new FormData();
      fd.append("logo", file);
      const res = await fetch(`${API_URL}/api/v1/public/upload/logo`, { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok || !json.success) { setMessage({ type: "error", text: t.logoUploadFailed }); return; }
      const url: string = json.data.url;
      setForm((prev) => {
        const next = { ...prev, logoUrl: url };
        formRef.current = next;
        scheduleAutosave(next);
        return next;
      });
    } catch {
      setMessage({ type: "error", text: t.logoUploadFailed });
    } finally {
      setLogoUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  // ── Status ────────────────────────────────────────────────────────────────
  async function handleStatusChange(next: "approved" | "suspended") {
    setStatusLoading(next);
    setMessage(null);
    try {
      const res = await fetch("/api/internal/registrations/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ businessId: business.id, status: next }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setMessage({ type: "error", text: json.error?.message ?? t.saveFailed });
        return;
      }
      setStatus(next);
    } catch {
      setMessage({ type: "error", text: t.saveFailed });
    } finally {
      setStatusLoading(null);
    }
  }

  // ── Derived ───────────────────────────────────────────────────────────────
  const localeCode = lang === "mk" ? "mk-MK" : lang === "sq" ? "sq-AL" : "en-US";
  const submittedDate = new Date(business.createdAt).toLocaleDateString(localeCode);
  const ownerFullName = `${business.owner.firstName} ${business.owner.lastName}`.trim();
  const initials = (form.name || business.name || "?")
    .trim()
    .split(/\s+/)
    .map((s) => s[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <div className="p-6 sm:p-8 max-w-3xl">
      {/* Back link */}
      <a
        href="/internal/businesses"
        className="inline-flex items-center gap-1 text-sm text-indigo-600 hover:text-indigo-500 transition-colors mb-6"
      >
        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18" />
        </svg>
        {t.backToRegistrations ?? t.backToBusinessesList ?? "Back"}
      </a>

      {/* Page header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{t.businessProfile}</h1>
          <p className="mt-1 text-sm text-gray-500" suppressHydrationWarning>
            {t.submittedOn} {submittedDate} · {ownerFullName}
          </p>
        </div>
        {/* Autosave indicator */}
        <div className="h-6 flex items-center gap-3">
          {saving && (
            <span className="flex items-center gap-1.5 text-xs text-gray-400">
              <svg className="w-3.5 h-3.5 animate-spin" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
              </svg>
              {t.autoSaving}
            </span>
          )}
          {!saving && saved && (
            <span className="flex items-center gap-1.5 text-xs text-emerald-600">
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
              </svg>
              {t.autoSaved}
            </span>
          )}
          {/* Status + admin buttons inline */}
          <div className="flex items-center gap-2">
            <BusinessStatusBadge status={status} />
            {status !== "approved" && (
              <button
                onClick={() => handleStatusChange("approved")}
                disabled={statusLoading !== null}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 px-2.5 py-1 text-xs font-semibold text-white transition-colors"
              >
                {statusLoading === "approved" ? "..." : t.approve}
              </button>
            )}
            {status !== "suspended" && (
              <button
                onClick={() => handleStatusChange("suspended")}
                disabled={statusLoading !== null}
                className="inline-flex items-center gap-1 rounded-lg bg-red-500 hover:bg-red-600 disabled:opacity-50 px-2.5 py-1 text-xs font-semibold text-white transition-colors"
              >
                {statusLoading === "suspended" ? "..." : t.suspend}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Message banner */}
      {message && (
        <div
          className={`mb-5 rounded-lg px-4 py-3 text-sm ${
            message.type === "success"
              ? "bg-green-50 text-green-700 border border-green-100"
              : "bg-red-50 text-red-700 border border-red-100"
          }`}
        >
          {message.text}
        </div>
      )}

      <div className="space-y-5">
        {/* Logo */}
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-4">
            <p className={LABEL_CLS + " mb-0"}>{t.logoLabel}</p>
            {slugInput && (
              <a
                href={`/book/${slugInput}`}
                target="_blank"
                rel="noopener noreferrer"
                title={t.viewPublicProfile ?? "View public profile"}
                className="flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-medium text-gray-600 hover:text-blue-600 hover:border-blue-300 transition-colors"
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                </svg>
                {t.viewPublicProfile ?? "Preview"}
              </a>
            )}
          </div>
          <div className="flex items-center gap-5">
            <div
              className="relative w-20 h-20 rounded-xl overflow-hidden shrink-0 shadow-sm cursor-pointer group/logo"
              onClick={() => fileInputRef.current?.click()}
              title={form.logoUrl ? t.changeLogo : t.uploadLogo}
            >
              {form.logoUrl ? (
                <img src={form.logoUrl} alt="logo" className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full bg-indigo-900 flex items-center justify-center text-white font-bold text-2xl">
                  {initials.charAt(0) || "?"}
                </div>
              )}
              <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover/logo:opacity-100 transition-opacity">
                <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
              </div>
              {logoUploading && (
                <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                  <svg className="w-5 h-5 text-white animate-spin" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                  </svg>
                </div>
              )}
            </div>
            <div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="text-sm font-semibold text-blue-600 hover:text-blue-700 transition-colors"
              >
                {form.logoUrl ? t.changeLogo : t.uploadLogo}
              </button>
              <p className="mt-1 text-xs text-gray-400">{t.logoHint}</p>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="hidden"
              onChange={handleLogoSelect}
            />
          </div>
        </div>

        {/* Business info */}
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <p className={LABEL_CLS}>{t.businessInfo}</p>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">{t.businessName}</label>
              <input
                className={INPUT_CLS}
                value={form.name}
                onChange={(e) => setField("name", e.target.value)}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">{t.serviceDescription}</label>
              <textarea
                className={`${INPUT_CLS} resize-none`}
                rows={3}
                maxLength={DESC_MAX}
                value={form.description}
                onChange={(e) => setField("description", e.target.value)}
              />
              <p className={`text-right text-xs mt-1 ${form.description.length >= DESC_MAX ? "text-red-500" : "text-gray-400"}`}>
                {form.description.length}/{DESC_MAX}
              </p>
            </div>
          </div>
        </div>

        {/* Location */}
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <p className={LABEL_CLS}>{t.address}</p>
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">{t.address}</label>
              <input className={INPUT_CLS} value={form.address} onChange={(e) => setField("address", e.target.value)} />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">{t.city}</label>
              <select
                className={INPUT_CLS + " bg-white"}
                value={CITIES.find((c) => c.value === form.city) ? form.city : ''}
                onChange={(e) => setField("city", e.target.value)}
              >
                <option value="">{t.selectCity ?? 'Select a city'}</option>
                {CITIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c[lang as 'mk' | 'en' | 'sq'] ?? c.en}
                  </option>
                ))}
                {/* If the stored value is not in the list, show it as a free-text option */}
                {form.city && !CITIES.find((c) => c.value === form.city) && (
                  <option value={form.city}>{form.city}</option>
                )}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">{t.labelGoogleMaps}</label>
              <input
                className={INPUT_CLS}
                value={form.mapsUrl}
                onChange={(e) => setField("mapsUrl", e.target.value)}
                placeholder="https://maps.google.com/..."
              />
            </div>
          </div>
        </div>

        {/* Contact */}
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <p className={LABEL_CLS}>{t.contactInfo}</p>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-sm font-medium text-gray-700">{t.businessPhone}</label>
                  {!phone2Visible && (
                    <button
                      type="button"
                      onClick={() => setPhone2Visible(true)}
                      className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 transition-colors"
                    >
                      {t.addAnotherPhone ?? "+ Add another"}
                    </button>
                  )}
                </div>
                <input
                  className={INPUT_CLS}
                  value={form.phone}
                  onChange={(e) => setField("phone", e.target.value)}
                  placeholder="+389 70 123 456"
                />
              </div>
              <div>
                {phone2Visible ? (
                  <>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-sm font-medium text-gray-700">{t.businessPhone} 2</label>
                      <button
                        type="button"
                        onClick={() => { setPhone2Visible(false); setField("phone2", ""); }}
                        className="text-xs font-semibold text-red-400 hover:text-red-600 transition-colors"
                      >
                        {t.remove ?? "Remove"}
                      </button>
                    </div>
                    <input
                      className={INPUT_CLS}
                      value={form.phone2}
                      onChange={(e) => setField("phone2", e.target.value)}
                      placeholder="+389 70 000 000"
                    />
                  </>
                ) : <div className="h-full" />}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">{t.businessEmail}</label>
                <input
                  type="email"
                  className={INPUT_CLS}
                  value={form.email}
                  onChange={(e) => setField("email", e.target.value)}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">{t.labelWebsite}</label>
                <input
                  className={INPUT_CLS}
                  value={form.website}
                  onChange={(e) => setField("website", e.target.value)}
                  placeholder="https://"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Legal */}
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <p className={LABEL_CLS}>{t.legalAndRegistration}</p>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">{t.ebmsLabel}</label>
              <input
                className={INPUT_CLS}
                value={form.ebms}
                onChange={(e) => {
                  const v = e.target.value.replace(/\D/g, "").slice(0, 7);
                  setField("ebms", v);
                }}
                placeholder="XXXXXXX"
                inputMode="numeric"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">{t.edbsLabel}</label>
              <input
                className={INPUT_CLS}
                value={form.edbs}
                onChange={(e) => {
                  const v = e.target.value.replace(/\D/g, "").slice(0, 13);
                  setField("edbs", v);
                }}
                placeholder="XXXXXXXXXXXXX"
                inputMode="numeric"
              />
            </div>
          </div>
        </div>

        {/* Public URL / Slug */}
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <div className="mb-3">
            <p className={LABEL_CLS}>{t.publicProfileUrl ?? "Public Profile URL"}</p>
          </div>
          <div className="flex items-center rounded-lg border border-gray-200 overflow-hidden focus-within:ring-2 focus-within:ring-blue-500 focus-within:border-transparent">
            <span className="px-3 py-2 text-sm text-gray-400 bg-gray-50 border-r border-gray-200 whitespace-nowrap shrink-0">
              {PUBLIC_BASE}/book/
            </span>
            <input
              className="flex-1 px-3 py-2 text-sm text-gray-900 focus:outline-none bg-white"
              value={slugInput}
              onChange={(e) => handleSlugChange(e.target.value)}
              placeholder="salon-name-city"
              spellCheck={false}
            />
            {slugSaving && (
              <svg className="w-4 h-4 animate-spin text-gray-400 mr-3 shrink-0" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
              </svg>
            )}
          </div>
          {slugError && (
            <p className="mt-1.5 text-xs text-red-500">
              {slugError === "slugInvalid"
                ? (t.slugInvalid ?? "Only lowercase letters, numbers and hyphens")
                : slugError === "slugTaken"
                  ? (t.slugTaken ?? "This URL is already taken")
                  : (t.slugSaveFailed ?? "Failed to save URL")}
            </p>
          )}
          {slugInput && !slugError && (
            <div className="mt-2 flex items-center gap-2">
              <span className="text-xs text-gray-400 truncate">{PUBLIC_BASE}/book/{slugInput}</span>
              <button
                onClick={() => navigator.clipboard.writeText(`${PUBLIC_BASE}/book/${slugInput}`)}
                className="shrink-0 text-gray-400 hover:text-gray-600 transition-colors"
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
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <p className={LABEL_CLS}>{t.socialLinks}</p>
          <div className="space-y-3">
            {[
              { key: "facebook", label: t.labelFacebook, placeholder: "https://facebook.com/...", color: "text-blue-600" },
              { key: "instagram", label: t.labelInstagram, placeholder: "@yourbusiness", color: "text-pink-500" },
              { key: "tiktok", label: t.labelTiktok, placeholder: "@yourbusiness", color: "text-gray-800" },
            ].map(({ key, label, placeholder, color }) => (
              <div key={key} className="flex items-center gap-3">
                <span className={`w-24 text-sm font-medium shrink-0 ${color}`}>{label}</span>
                <input
                  className={INPUT_CLS}
                  value={(form as Record<string, string>)[key]}
                  onChange={(e) => setField(key, e.target.value)}
                  placeholder={placeholder}
                />
              </div>
            ))}
          </div>
        </div>

        {/* Subscription */}
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <p className={LABEL_CLS}>{t.subscription ?? 'Subscription'}</p>
          {currentSub ? (
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center rounded-full bg-indigo-50 text-indigo-700 px-3 py-1 text-sm font-semibold">
                  {currentSub.plan}
                </span>
                <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                  currentSub.status === 'trial'
                    ? 'bg-amber-50 text-amber-700'
                    : currentSub.status === 'active'
                    ? 'bg-green-50 text-green-700'
                    : 'bg-gray-100 text-gray-600'
                }`}>
                  {currentSub.status === 'trial' ? (t.trial ?? 'Trial') : currentSub.status === 'active' ? (t.active ?? 'Active') : (t.cancelled ?? 'Cancelled')}
                </span>
              </div>

              <div className="divide-y divide-gray-100 text-sm">
                <div className="flex justify-between py-2">
                  <span className="text-gray-500">{t.monthlyFee ?? 'Monthly fee'}</span>
                  <span className="font-medium text-gray-900">{Number(currentSub.monthlyFee).toLocaleString()} MKD</span>
                </div>
                <div className="flex justify-between py-2">
                  <span className="text-gray-500">{t.startDate ?? 'Start date'}</span>
                  <span className="font-medium text-gray-900">{new Date(currentSub.startDate).toLocaleDateString()}</span>
                </div>
                {currentSub.status === 'trial' && currentSub.trialEndDate && (
                  <div className="flex justify-between py-2">
                    <span className="text-gray-500">{t.trialEndsOn ?? 'Trial ends on'}</span>
                    <span className="font-medium text-amber-700">{new Date(currentSub.trialEndDate).toLocaleDateString()}</span>
                  </div>
                )}
              </div>

              <button
                onClick={() => setShowPlanPicker((v) => !v)}
                className="text-sm font-medium text-indigo-600 hover:text-indigo-800 transition-colors"
              >
                {showPlanPicker ? (t.cancel ?? 'Cancel') : (t.changePlan ?? 'Change plan')}
              </button>

              {showPlanPicker && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                  {availablePlans.map((p) => (
                    <button
                      key={p.id}
                      disabled={changingPlan || p.id === currentSub.subscriptionModel?.id}
                      onClick={() => handleChangePlan(p.id)}
                      className={`rounded-lg border p-3 text-left text-sm transition-colors ${
                        p.id === currentSub.subscriptionModel?.id
                          ? 'border-indigo-300 bg-indigo-50 cursor-default'
                          : 'border-gray-200 hover:border-indigo-300 hover:bg-indigo-50'
                      }`}
                    >
                      <span className="font-semibold text-gray-900">{p.name}</span>
                      <span className="block text-xs text-gray-500 mt-0.5">{p.monthlyPrice.toLocaleString()} MKD/{t.perMonth ?? 'mo'}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-gray-400">{t.noSubscription ?? 'No subscription assigned'}</p>
              <button
                onClick={() => setShowPlanPicker((v) => !v)}
                className="text-sm font-medium text-indigo-600 hover:text-indigo-800 transition-colors"
              >
                {showPlanPicker ? (t.cancel ?? 'Cancel') : (t.assignPlan ?? 'Assign plan')}
              </button>
              {showPlanPicker && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                  {availablePlans.map((p) => (
                    <button
                      key={p.id}
                      disabled={changingPlan}
                      onClick={() => handleChangePlan(p.id)}
                      className="rounded-lg border border-gray-200 hover:border-indigo-300 hover:bg-indigo-50 p-3 text-left text-sm transition-colors"
                    >
                      <span className="font-semibold text-gray-900">{p.name}</span>
                      <span className="block text-xs text-gray-500 mt-0.5">{p.monthlyPrice.toLocaleString()} MKD/{t.perMonth ?? 'mo'}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Owner info (read-only) */}
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <p className={LABEL_CLS}>{t.ownerSection}</p>
          <div className="divide-y divide-gray-100">
            <ReadonlyRow label={t.name} value={`${business.owner.firstName} ${business.owner.lastName}`.trim()} />
            <ReadonlyRow label={t.email} value={business.owner.email} />
            <ReadonlyRow label={t.phone} value={business.owner.phone} />
          </div>
        </div>
      </div>
    </div>
  );
}

function ReadonlyRow({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="flex items-center justify-between py-2.5 text-sm">
      <span className="text-gray-500">{label}</span>
      <span className="text-gray-900 font-medium">{value || "—"}</span>
    </div>
  );
}
