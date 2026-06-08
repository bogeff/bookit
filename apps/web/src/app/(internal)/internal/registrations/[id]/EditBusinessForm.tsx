"use client";

import { useEffect, useRef, useState } from "react";
import type { BusinessStatus } from "@bookit/types";
import { useLanguage } from "@/contexts/LanguageContext";

function LocalizedStatusBadge({ status, t }: { status: BusinessStatus; t: Record<string, string> }) {
  const cfg: Record<BusinessStatus, { label: string; cls: string }> = {
    approved: { label: t.statusApproved ?? 'Approved', cls: 'bg-green-100 text-green-800' },
    pending:  { label: t.statusPending  ?? 'Pending',  cls: 'bg-yellow-100 text-yellow-800' },
    suspended:{ label: t.statusSuspended ?? 'Suspended', cls: 'bg-red-100 text-red-800' },
  };
  const { label, cls } = cfg[status] ?? cfg.pending;
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${cls}`}>
      {label}
    </span>
  );
}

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

function generatePassword(length = 12): string {
  const upper = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const lower = 'abcdefghijklmnopqrstuvwxyz';
  const digits = '0123456789';
  const special = '!@#$%^&*()-_=+[]{}';
  const all = upper + lower + digits + special;
  const arr = [
    upper[Math.floor(Math.random() * upper.length)],
    lower[Math.floor(Math.random() * lower.length)],
    digits[Math.floor(Math.random() * digits.length)],
    special[Math.floor(Math.random() * special.length)],
  ];
  for (let i = arr.length; i < length; i++) arr.push(all[Math.floor(Math.random() * all.length)]);
  return arr.sort(() => Math.random() - 0.5).join('');
}

const INPUT_CLS =
  "w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#E80819] focus:border-transparent transition-colors";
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
  isFeatured: boolean;
  isOnlineBookingEnabled: boolean;
  createdAt: string;
  owner: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    createdAt: string;
    twoFactorEnabled: boolean;
    twoFactorConfigured: boolean;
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

  // ── Featured ──────────────────────────────────────────────────────────────
  const [isFeatured, setIsFeatured] = useState(business.isFeatured ?? false);
  const [featureTogglingLoading, setFeatureTogglingLoading] = useState(false);
  const [featuredCapError, setFeaturedCapError] = useState<string | null>(null);

  // ── Online booking enabled ─────────────────────────────────────────────────
  const [isOnlineBookingEnabled, setIsOnlineBookingEnabled] = useState(business.isOnlineBookingEnabled ?? true);
  const [onlineBookingLoading, setOnlineBookingLoading] = useState(false);

  // ── Three-dot menu ────────────────────────────────────────────────────────
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const [resetPwLoading, setResetPwLoading] = useState(false);
  const [generatedPwd, setGeneratedPwd] = useState('');
  const [showGeneratedPwdModal, setShowGeneratedPwdModal] = useState(false);
  const [pwdCopied, setPwdCopied] = useState(false);
  const [impersonateLoading, setImpersonateLoading] = useState(false);
  const [confirmStatus, setConfirmStatus] = useState<'approved' | 'suspended' | null>(null);
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(business.owner.twoFactorEnabled);
  const [twoFactorConfigured, setTwoFactorConfigured] = useState(business.owner.twoFactorConfigured);
  const [twoFaLoading, setTwoFaLoading] = useState(false);
  const [confirm2faDisable, setConfirm2faDisable] = useState(false);
  const [confirm2faRestart, setConfirm2faRestart] = useState(false);

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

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
      // Route through Next.js proxy so httpOnly access_token cookie is included automatically
      const res = await fetch(`/api/v1/internal/registrations/${business.id}/subscription`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subscriptionModelId: planId }),
      });
      const json = await res.json();
      if (json.success) {
        setCurrentSub(json.data);
        setShowPlanPicker(false);
      } else {
        setMessage({ type: "error", text: json.error?.message ?? t.saveFailed });
      }
    } catch {
      setMessage({ type: "error", text: t.saveFailed });
    } finally {
      setChangingPlan(false);
    }
  }

  async function handleToggleFeatured() {
    setFeatureTogglingLoading(true);
    setFeaturedCapError(null);
    const next = !isFeatured;
    try {
      const res = await fetch(`/api/v1/internal/registrations/${business.id}/featured`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isFeatured: next }),
      });
      const json = await res.json();
      if (json.success) {
        setIsFeatured(json.data.isFeatured);
      } else if (json.error?.code === "FEATURED_CAP_REACHED") {
        setFeaturedCapError(json.error.message);
      } else {
        setMessage({ type: "error", text: json.error?.message ?? t.saveFailed });
      }
    } catch {
      setMessage({ type: "error", text: t.saveFailed });
    } finally {
      setFeatureTogglingLoading(false);
    }
  }

  async function handleImpersonate() {
    setMenuOpen(false);
    setImpersonateLoading(true);
    try {
      // 1. Get impersonation token via proxy (auth handled server-side)
      const impRes = await fetch(`/api/v1/internal/impersonate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: business.owner.id }),
      });
      const impJson = await impRes.json();
      if (!impJson.success || !impJson.data?.token) {
        setMessage({ type: "error", text: impJson.error?.message ?? t.saveFailed });
        return;
      }

      // 2. Set the ghost_token cookie in current browser session
      const ghostRes = await fetch("/api/auth/start-ghost", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: impJson.data.token }),
      });
      if (!ghostRes.ok) {
        setMessage({ type: "error", text: t.saveFailed });
        return;
      }

      // 3. Open client dashboard in new tab — cookie is shared across tabs
      const ghostBiz = encodeURIComponent(business.name);
      const ghostName = encodeURIComponent(`${business.owner.firstName} ${business.owner.lastName}`);
      window.open(`/client/dashboard?_gb=${ghostBiz}&_gn=${ghostName}`, "_blank");
    } catch {
      setMessage({ type: "error", text: t.saveFailed });
    } finally {
      setImpersonateLoading(false);
    }
  }

  async function handleResetPassword() {
    const newPwd = generatePassword(12);
    setResetPwLoading(true);
    try {
      const res = await fetch(`/api/v1/internal/users/${business.owner.id}/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newPassword: newPwd }),
      });
      const json = await res.json();
      if (json.success) {
        setMenuOpen(false);
        setGeneratedPwd(newPwd);
        setShowGeneratedPwdModal(true);
      } else {
        setMessage({ type: "error", text: json.error?.message ?? t.saveFailed });
      }
    } catch {
      setMessage({ type: "error", text: t.saveFailed });
    } finally {
      setResetPwLoading(false);
    }
  }

  function handleToggle2FA() {
    if (!twoFactorConfigured || twoFaLoading) return;
    // Disabling weakens the account — confirm first. Re-enabling is safe, apply at once.
    if (twoFactorEnabled) {
      setConfirm2faDisable(true);
    } else {
      void set2FAEnabled(true);
    }
  }

  async function set2FAEnabled(enabled: boolean) {
    setConfirm2faDisable(false);
    setTwoFaLoading(true);
    try {
      const res = await fetch(`/api/v1/internal/registrations/${business.id}/2fa`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setTwoFactorEnabled(json.data.twoFactorEnabled);
        setMessage({
          type: 'success',
          text: enabled
            ? (t.twoFaEnabledSuccess ?? '2FA has been enabled for this account')
            : (t.twoFaDisabledSuccess ?? '2FA has been disabled for this account'),
        });
      } else {
        setMessage({ type: 'error', text: json.error?.message ?? t.saveFailed });
      }
    } catch {
      setMessage({ type: 'error', text: t.saveFailed });
    } finally {
      setTwoFaLoading(false);
    }
  }

  async function handleRestart2FA() {
    setConfirm2faRestart(false);
    setTwoFaLoading(true);
    try {
      const res = await fetch(`/api/v1/internal/registrations/${business.id}/2fa/reset`, {
        method: 'POST',
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setTwoFactorConfigured(false);
        setTwoFactorEnabled(false);
        setMessage({ type: 'success', text: t.twoFaRestartedSuccess ?? '2FA has been reset' });
      } else {
        setMessage({ type: 'error', text: json.error?.message ?? t.saveFailed });
      }
    } catch {
      setMessage({ type: 'error', text: t.saveFailed });
    } finally {
      setTwoFaLoading(false);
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

  // ── Online booking toggle ─────────────────────────────────────────────────
  async function handleOnlineBookingToggle(enabled: boolean) {
    setOnlineBookingLoading(true);
    try {
      const res = await fetch(`/api/internal/businesses/${business.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isOnlineBookingEnabled: enabled }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setMessage({ type: "error", text: json.error?.message ?? t.saveFailed });
        return;
      }
      setIsOnlineBookingEnabled(enabled);
    } catch {
      setMessage({ type: "error", text: t.saveFailed });
    } finally {
      setOnlineBookingLoading(false);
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
        className="inline-flex items-center gap-1 text-sm text-[#E80819] hover:text-[#E80819] transition-colors mb-6"
      >
        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18" />
        </svg>
        {t.backToRegistrations ?? t.backToBusinessesList ?? "Back"}
      </a>

      {/* Featured toggle — prominent at the top */}
      <div className="flex items-center justify-between mb-4 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
        <div className="flex items-center gap-2.5">
          <svg className="w-4 h-4 text-amber-500" fill="currentColor" viewBox="0 0 20 20">
            <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
          </svg>
          <div>
            <p className="text-sm font-semibold text-amber-800">{t.featuredBusiness ?? 'Featured on homepage'}</p>
            <p className="text-xs text-amber-600">{t.featuredBusinessHint ?? 'Appears in the promoted businesses tiles on the homepage'}</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {featuredCapError && (
            <p className="text-xs text-red-600 max-w-[180px] text-right">{featuredCapError}</p>
          )}
          <button
            type="button"
            role="switch"
            aria-checked={isFeatured}
            disabled={featureTogglingLoading}
            onClick={handleToggleFeatured}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors duration-150 disabled:opacity-50 ${isFeatured ? 'bg-amber-500' : 'bg-gray-200'}`}
          >
            <span className={`absolute top-1 left-1 h-4 w-4 rounded-full bg-white shadow transition-transform duration-150 ${isFeatured ? 'translate-x-5' : 'translate-x-0'}`} />
          </button>
        </div>
      </div>

      {/* Page header */}
      <div className="flex items-start justify-between mb-8 gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{t.businessProfile}</h1>
          <p className="mt-1 text-sm text-gray-500" suppressHydrationWarning>
            {t.submittedOn} {submittedDate} · {ownerFullName}
          </p>
        </div>
        {/* Autosave + status badge + three-dot menu */}
        <div className="flex items-center gap-3 shrink-0">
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
          <LocalizedStatusBadge status={status} t={t} />

          {/* Three-dot menu */}
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              disabled={impersonateLoading}
              className="p-1.5 rounded-lg border border-gray-200 hover:bg-gray-50 transition-colors disabled:opacity-50"
              title="Actions"
            >
              <svg className="w-4 h-4 text-gray-500" fill="currentColor" viewBox="0 0 24 24">
                <path d="M12 5a1.5 1.5 0 110-3 1.5 1.5 0 010 3zm0 7a1.5 1.5 0 110-3 1.5 1.5 0 010 3zm0 7a1.5 1.5 0 110-3 1.5 1.5 0 010 3z" />
              </svg>
            </button>

            {menuOpen && (
              <div className="absolute right-0 top-full mt-1 w-44 bg-white border border-gray-200 rounded-xl shadow-lg z-50 overflow-hidden">
                <button
                  type="button"
                  onClick={handleImpersonate}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                  </svg>
                  {t.loginAs ?? t.loginAsAction ?? 'Log in as'}
                </button>
                <button
                  type="button"
                  onClick={() => { void handleResetPassword(); }}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
                  </svg>
                  {t.resetPasswordAction ?? 'Reset password'}
                </button>
                <div className="border-t border-gray-100 my-0.5" />
                {status !== "approved" && (
                  <button
                    type="button"
                    onClick={() => { setMenuOpen(false); setConfirmStatus("approved"); }}
                    disabled={statusLoading !== null}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-sm text-emerald-700 hover:bg-emerald-50 transition-colors disabled:opacity-50"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                    {t.approve}
                  </button>
                )}
                {status !== "suspended" && (
                  <button
                    type="button"
                    onClick={() => { setMenuOpen(false); setConfirmStatus("suspended"); }}
                    disabled={statusLoading !== null}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-sm text-red-600 hover:bg-red-50 transition-colors disabled:opacity-50"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
                    </svg>
                    {t.suspend}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Two-factor authentication — admin toggle + restart, shown below the status */}
      <div className="flex items-center justify-between mb-6 bg-white border border-gray-200 rounded-xl px-4 py-3">
        <div className="flex items-center gap-2.5">
          <svg className="w-4 h-4 text-blue-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8}
              d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z"
            />
          </svg>
          <div>
            <p className="text-sm font-semibold text-gray-800">{t.twoFactorAuth ?? 'Two-factor authentication'}</p>
            <p className="text-xs text-gray-500 mt-0.5">
              {twoFactorConfigured
                ? (t.twoFaManageHint ?? 'Turn off to allow login without a code. Restart to force a fresh setup.')
                : (t.twoFaNeverConfigured ?? '2FA not configured')}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          {/* Restart 2FA — usable only once the owner has set up 2FA */}
          <button
            type="button"
            onClick={() => setConfirm2faRestart(true)}
            disabled={!twoFactorConfigured || twoFaLoading}
            className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            {t.restart2FA ?? 'Restart 2FA'}
          </button>
          {/* Enable/disable toggle */}
          <button
            type="button"
            role="switch"
            aria-checked={twoFactorEnabled}
            disabled={!twoFactorConfigured || twoFaLoading}
            onClick={handleToggle2FA}
            title={twoFactorConfigured ? undefined : (t.twoFaNeverConfigured ?? '2FA not configured')}
            className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors duration-150 disabled:opacity-40 disabled:cursor-not-allowed ${twoFactorEnabled ? 'bg-blue-500' : 'bg-gray-200'} ${twoFactorConfigured && !twoFaLoading ? 'cursor-pointer' : ''}`}
          >
            <span className={`absolute top-1 left-1 h-4 w-4 rounded-full bg-white shadow transition-transform duration-150 ${twoFactorEnabled ? 'translate-x-5' : 'translate-x-0'}`} />
          </button>
        </div>
      </div>

      {/* Confirm status modal */}
      {confirmStatus && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setConfirmStatus(null)} />
          <div className="relative w-full max-w-sm bg-white rounded-2xl shadow-xl p-6">
            <div className={`w-10 h-10 rounded-full flex items-center justify-center mb-4 mx-auto ${confirmStatus === 'approved' ? 'bg-emerald-50' : 'bg-red-50'}`}>
              {confirmStatus === 'approved' ? (
                <svg className="w-5 h-5 text-emerald-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              ) : (
                <svg className="w-5 h-5 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
                </svg>
              )}
            </div>
            <h3 className="text-sm font-semibold text-gray-900 text-center mb-2">
              {confirmStatus === 'approved' ? (t.confirmApproveTitle ?? 'Approve this business?') : (t.confirmSuspendTitle ?? 'Suspend this business?')}
            </h3>
            <p className="text-xs text-gray-500 text-center mb-5">
              {confirmStatus === 'approved' ? (t.confirmApproveDesc ?? 'The business will be approved and the owner will be able to log in.') : (t.confirmSuspendDesc ?? 'The business will be suspended and the owner will lose access.')}
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => setConfirmStatus(null)}
                className="flex-1 rounded-xl border border-gray-200 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
              >
                {t.cancel}
              </button>
              <button
                onClick={() => { const s = confirmStatus; setConfirmStatus(null); handleStatusChange(s); }}
                disabled={statusLoading !== null}
                className={`flex-1 rounded-xl py-2 text-sm font-bold text-white transition-colors disabled:opacity-50 ${confirmStatus === 'approved' ? 'bg-emerald-500 hover:bg-emerald-600' : 'bg-red-500 hover:bg-red-600'}`}
              >
                {statusLoading ? '...' : confirmStatus === 'approved' ? t.approve : t.suspend}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Generated password display modal */}
      {showGeneratedPwdModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => { setShowGeneratedPwdModal(false); setPwdCopied(false); }} />
          <div className="relative w-full max-w-sm bg-white rounded-2xl shadow-2xl ring-1 ring-gray-200 p-6">
            <div className="w-12 h-12 rounded-full bg-red-100 flex items-center justify-center mx-auto mb-4">
              <svg className="w-6 h-6 text-[#E80819]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
              </svg>
            </div>
            <h3 className="text-center text-base font-semibold text-gray-900 mb-1">
              {t.resetPasswordTitle ?? 'Password reset'}
            </h3>
            <p className="text-center text-xs text-gray-400 mb-4">
              {t.resetPasswordDesc ?? 'New password for'} <span className="font-medium text-gray-600">{business.name}</span>
            </p>
            <div className="flex items-center gap-2 bg-gray-50 border border-gray-200 rounded-xl px-3 py-2.5 mb-5">
              <code className="flex-1 text-sm font-mono text-gray-900 select-all break-all">{generatedPwd}</code>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(generatedPwd).then(() => {
                    setPwdCopied(true);
                    setTimeout(() => setPwdCopied(false), 2000);
                  }).catch(() => {});
                }}
                title={t.copyPassword ?? 'Copy'}
                className={`shrink-0 flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition-all duration-150 ${
                  pwdCopied
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-red-100 text-[#E80819] hover:bg-red-200'
                }`}
              >
                {pwdCopied ? (
                  <>
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                    {t.passwordCopied ?? 'Copied!'}
                  </>
                ) : (
                  <>
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                    </svg>
                    {t.copyPassword ?? 'Copy'}
                  </>
                )}
              </button>
            </div>
            <button
              onClick={() => { setShowGeneratedPwdModal(false); setPwdCopied(false); }}
              className="w-full px-4 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-sm font-medium text-gray-700 transition-colors"
            >
              {t.close ?? 'Close'}
            </button>
          </div>
        </div>
      )}

      {/* Disable 2FA confirmation modal */}
      {confirm2faDisable && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setConfirm2faDisable(false)} />
          <div className="relative w-full max-w-sm bg-white rounded-2xl shadow-xl p-6">
            <div className="w-10 h-10 rounded-full bg-amber-50 flex items-center justify-center mb-4 mx-auto">
              <svg className="w-5 h-5 text-amber-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z"
                />
              </svg>
            </div>
            <h3 className="text-sm font-semibold text-gray-900 text-center mb-2">
              {t.confirm2faDisableTitle ?? 'Disable two-factor authentication?'}
            </h3>
            <p className="text-xs text-gray-500 text-center mb-5">
              {t.confirm2faDisableDesc ?? 'This will disable 2FA for this account. The owner will not be required to enter a code on their next login.'}
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => setConfirm2faDisable(false)}
                className="flex-1 rounded-xl border border-gray-200 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
              >
                {t.cancel}
              </button>
              <button
                onClick={() => set2FAEnabled(false)}
                className="flex-1 rounded-xl bg-amber-500 hover:bg-amber-600 py-2 text-sm font-bold text-white transition-colors"
              >
                {t.disable2FA ?? 'Disable 2FA'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Restart 2FA confirmation modal */}
      {confirm2faRestart && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setConfirm2faRestart(false)} />
          <div className="relative w-full max-w-sm bg-white rounded-2xl shadow-xl p-6">
            <div className="w-10 h-10 rounded-full bg-blue-50 flex items-center justify-center mb-4 mx-auto">
              <svg className="w-5 h-5 text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                />
              </svg>
            </div>
            <h3 className="text-sm font-semibold text-gray-900 text-center mb-2">
              {t.confirm2faRestartTitle ?? 'Restart two-factor authentication?'}
            </h3>
            <p className="text-xs text-gray-500 text-center mb-5">
              {t.confirm2faRestartDesc ?? 'This removes the current 2FA setup. The client must scan a new QR code and set up 2FA again from scratch.'}
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => setConfirm2faRestart(false)}
                className="flex-1 rounded-xl border border-gray-200 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
              >
                {t.cancel}
              </button>
              <button
                onClick={handleRestart2FA}
                className="flex-1 rounded-xl bg-blue-500 hover:bg-blue-600 py-2 text-sm font-bold text-white transition-colors"
              >
                {t.restart2FA ?? 'Restart 2FA'}
              </button>
            </div>
          </div>
        </div>
      )}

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
                <div className="w-full h-full bg-[#E80819] flex items-center justify-center text-white font-bold text-2xl">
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
                      className="text-xs font-semibold text-[#E80819] hover:text-[#cc0614] transition-colors"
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
              <div className="w-10 h-6 rounded-full bg-gray-200 peer-checked:bg-[#E80819] transition-colors" />
              <div className="absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform peer-checked:translate-x-4" />
            </div>
            <span className="text-sm font-medium text-gray-700">
              {t.enableOnlineReservations ?? 'Enable online reservations'}
            </span>
            {onlineBookingLoading && (
              <svg className="w-4 h-4 animate-spin text-gray-400 shrink-0" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
              </svg>
            )}
          </label>

          <div className={`flex items-center rounded-lg border border-gray-200 overflow-hidden focus-within:ring-2 focus-within:ring-blue-500 focus-within:border-transparent ${!isOnlineBookingEnabled ? 'opacity-40 pointer-events-none' : ''}`}>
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
        <div className={`bg-white rounded-xl border border-gray-200 p-6 ${!isOnlineBookingEnabled ? 'opacity-40 pointer-events-none' : ''}`}>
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
              {(() => {
                const isFreeSub = Number(currentSub.monthlyFee) === 0;
                return (
                  <>
                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center rounded-full bg-red-50 text-[#E80819] px-3 py-1 text-sm font-semibold">
                        {currentSub.plan}
                      </span>
                      <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        isFreeSub
                          ? 'bg-gray-100 text-gray-600'
                          : currentSub.status === 'trial'
                          ? 'bg-amber-50 text-amber-700'
                          : currentSub.status === 'active'
                          ? 'bg-green-50 text-green-700'
                          : 'bg-gray-100 text-gray-600'
                      }`}>
                        {isFreeSub
                          ? (t.freePlan ?? 'Free plan')
                          : currentSub.status === 'trial'
                          ? (t.trial ?? 'Trial')
                          : currentSub.status === 'active'
                          ? (t.active ?? 'Active')
                          : (t.cancelled ?? 'Cancelled')}
                      </span>
                    </div>

                    <div className="divide-y divide-gray-100 text-sm">
                      <div className="flex justify-between py-2">
                        <span className="text-gray-500">{t.monthlyFee ?? 'Monthly fee'}</span>
                        <span className="font-medium text-gray-900">
                          {isFreeSub
                            ? (t.freePlan ?? 'Free plan')
                            : `${Number(currentSub.monthlyFee).toLocaleString()} ${t.denarsMonthly ?? 'MKD'}`}
                        </span>
                      </div>
                      <div className="flex justify-between py-2">
                        <span className="text-gray-500">{t.startDate ?? 'Start date'}</span>
                        <span className="font-medium text-gray-900">{new Date(currentSub.startDate).toLocaleDateString()}</span>
                      </div>
                      {!isFreeSub && currentSub.status === 'trial' && currentSub.trialEndDate && (
                        <div className="flex justify-between py-2">
                          <span className="text-gray-500">{t.trialEndsOn ?? 'Trial ends on'}</span>
                          <span className="font-medium text-amber-700">{new Date(currentSub.trialEndDate).toLocaleDateString()}</span>
                        </div>
                      )}
                    </div>
                  </>
                );
              })()}

              <button
                onClick={() => setShowPlanPicker((v) => !v)}
                className="text-sm font-medium text-[#E80819] hover:text-[#cc0614] transition-colors"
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
                          ? 'border-red-300 bg-red-50 cursor-default'
                          : 'border-gray-200 hover:border-red-300 hover:bg-red-50'
                      }`}
                    >
                      <span className="font-semibold text-gray-900">{p.name}</span>
                      <span className="block text-xs text-gray-500 mt-0.5">
                        {p.monthlyPrice === 0
                          ? (t.freePlan ?? 'Free')
                          : `${p.monthlyPrice.toLocaleString()} ${t.denarsMonthly ?? 'MKD/mo'}`}
                      </span>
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
                className="text-sm font-medium text-[#E80819] hover:text-[#cc0614] transition-colors"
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
                      className="rounded-lg border border-gray-200 hover:border-red-300 hover:bg-red-50 p-3 text-left text-sm transition-colors"
                    >
                      <span className="font-semibold text-gray-900">{p.name}</span>
                      <span className="block text-xs text-gray-500 mt-0.5">
                        {p.monthlyPrice === 0
                          ? (t.freePlan ?? 'Free')
                          : `${p.monthlyPrice.toLocaleString()} ${t.denarsMonthly ?? 'MKD/mo'}`}
                      </span>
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
