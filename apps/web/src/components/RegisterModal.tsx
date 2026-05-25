"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { useRegisterModal } from "@/contexts/RegisterModalContext";
import { useLoginModal } from "@/contexts/LoginModalContext";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

const INPUT_CLS =
  "w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm focus:border-[#E80819] focus:outline-none focus:ring-2 focus:ring-[#E80819]/20 transition-colors placeholder:text-gray-300";

const SELECT_CLS =
  "w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm focus:border-[#E80819] focus:outline-none focus:ring-2 focus:ring-[#E80819]/20 transition-colors bg-white";

const CITIES: { value: string; mk: string; en: string; sq: string }[] = [
  { value: "Скопје", mk: "Скопје", en: "Skopje", sq: "Shkup" },
  { value: "Битола", mk: "Битола", en: "Bitola", sq: "Manastir" },
  { value: "Куманово", mk: "Куманово", en: "Kumanovo", sq: "Kumanovë" },
  { value: "Прилеп", mk: "Прилеп", en: "Prilep", sq: "Prillep" },
  { value: "Тетово", mk: "Тетово", en: "Tetovo", sq: "Tetovë" },
  { value: "Охрид", mk: "Охрид", en: "Ohrid", sq: "Ohër" },
  { value: "Велес", mk: "Велес", en: "Veles", sq: "Velesi" },
  { value: "Штип", mk: "Штип", en: "Shtip", sq: "Shtip" },
  { value: "Кочани", mk: "Кочани", en: "Kochani", sq: "Koçani" },
  { value: "Кавадарци", mk: "Кавадарци", en: "Kavadarci", sq: "Kavadarcë" },
  { value: "Струмица", mk: "Струмица", en: "Strumica", sq: "Strumicë" },
  { value: "Гостивар", mk: "Гостивар", en: "Gostivar", sq: "Gostivar" },
  { value: "Дебар", mk: "Дебар", en: "Debar", sq: "Dibër" },
  { value: "Кичево", mk: "Кичево", en: "Kichevo", sq: "Kërçovë" },
  { value: "Свети Николе", mk: "Свети Николе", en: "Sveti Nikole", sq: "Shën Nikollë" },
  { value: "Струга", mk: "Струга", en: "Struga", sq: "Strugë" },
  { value: "Радовиш", mk: "Радовиш", en: "Radovish", sq: "Radovisht" },
  { value: "Гевгелија", mk: "Гевгелија", en: "Gevgelija", sq: "Gjevgjeli" },
  { value: "Делчево", mk: "Делчево", en: "Delchevo", sq: "Delçevë" },
  { value: "Виница", mk: "Виница", en: "Vinica", sq: "Vinicë" },
  { value: "Неготино", mk: "Неготино", en: "Negotino", sq: "Negotinë" },
  { value: "Берово", mk: "Берово", en: "Berovo", sq: "Berovë" },
  { value: "Демир Хисар", mk: "Демир Хисар", en: "Demir Hisar", sq: "Demir Hisar" },
  { value: "Крушево", mk: "Крушево", en: "Krushevo", sq: "Krushevë" },
  { value: "Кратово", mk: "Кратово", en: "Kratovo", sq: "Kratovë" },
  { value: "Пробиштип", mk: "Пробиштип", en: "Probistip", sq: "Probishtip" },
  { value: "Валандово", mk: "Валандово", en: "Valandovo", sq: "Valandovë" },
  { value: "Богданци", mk: "Богданци", en: "Bogdanci", sq: "Bogdancë" },
  { value: "Ресен", mk: "Ресен", en: "Resen", sq: "Resen" },
  { value: "Македонска Каменица", mk: "Македонска Каменица", en: "Makedonska Kamenica", sq: "Makedonska Kamenica" },
  { value: "Македонски Брод", mk: "Македонски Брод", en: "Makedonski Brod", sq: "Makedonski Brod" },
];

interface FormState {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  password: string;
  businessName: string;
  address: string;
  city: string;
  ebms: string;
  edbs: string;
  businessPhone: string;
  businessEmail: string;
}

const EMPTY: FormState = {
  firstName: "", lastName: "", email: "", phone: "", password: "",
  businessName: "", address: "", city: "", ebms: "", edbs: "",
  businessPhone: "", businessEmail: "",
};

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1.5">{label}</label>
      {children}
      {hint && <p className="mt-1 text-xs text-gray-400">{hint}</p>}
    </div>
  );
}

export function RegisterModal() {
  const { isOpen, close, selectedPlan } = useRegisterModal();
  const { t, lang } = useLanguage();
  const { open: openLogin } = useLoginModal();

  const [step, setStep] = useState<"form" | "success">("form");
  const [form, setForm] = useState<FormState>(EMPTY);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const firstRef = useRef<HTMLInputElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isOpen, close]);

  // Focus first field on open; full reset on close
  useEffect(() => {
    if (isOpen) {
      setStep("form");
      setForm(EMPTY);
      setLogoFile(null);
      setLogoPreview(null);
      setError(null);
      setTimeout(() => firstRef.current?.focus(), 50);
    }
  }, [isOpen]);

  const handleLogoChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    setLogoFile(file);
    if (file) {
      const reader = new FileReader();
      reader.onload = (ev) => setLogoPreview(ev.target?.result as string);
      reader.readAsDataURL(file);
    } else {
      setLogoPreview(null);
    }
  }, []);

  // Body scroll lock
  useEffect(() => {
    document.body.style.overflow = isOpen ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [isOpen]);

  function set(field: keyof FormState) {
    return (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm((prev) => ({ ...prev, [field]: e.target.value }));
  }

  function setPhone(field: "phone" | "businessPhone") {
    return (e: React.ChangeEvent<HTMLInputElement>) => {
      const val = e.target.value.replace(/\D/g, "").slice(0, 9);
      setForm((prev) => ({ ...prev, [field]: val }));
    };
  }

  function setDigits(field: "ebms" | "edbs", max: number) {
    return (e: React.ChangeEvent<HTMLInputElement>) => {
      const val = e.target.value.replace(/\D/g, "").slice(0, max);
      setForm((prev) => ({ ...prev, [field]: val }));
    };
  }

  function setCity(e: React.ChangeEvent<HTMLSelectElement>) {
    setForm((prev) => ({ ...prev, city: e.target.value }));
  }

  const canSubmit =
    form.firstName.trim() !== "" &&
    form.lastName.trim() !== "" &&
    form.email.trim() !== "" &&
    /^07\d{7}$/.test(form.phone) &&
    form.password.trim() !== "" &&
    form.businessName.trim() !== "" &&
    form.address.trim() !== "" &&
    form.city !== "" &&
    /^\d{7}$/.test(form.ebms) &&
    /^\d{13}$/.test(form.edbs) &&
    /^07\d{7}$/.test(form.businessPhone) &&
    form.businessEmail.trim() !== "";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      // 1. Upload logo if one was selected
      let logoUrl: string | null = null;
      if (logoFile) {
        const fd = new FormData();
        fd.append("logo", logoFile);
        const uploadRes = await fetch(`${API_URL}/api/v1/public/upload/logo`, {
          method: "POST",
          body: fd,
        });
        const uploadJson = await uploadRes.json();
        if (!uploadRes.ok || !uploadJson.success) {
          setError(t.logoUploadFailed ?? t.somethingWentWrong);
          return;
        }
        logoUrl = uploadJson.data.url;
      }

      // 2. Submit registration
      const res = await fetch(`${API_URL}/api/v1/registrations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          ...(logoUrl != null ? { logoUrl } : {}),
          ...(selectedPlan ? { selectedPlanId: selectedPlan.id } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.error?.message ?? t.somethingWentWrong);
        return;
      }
      setStep("success");
    } catch {
      setError(t.somethingWentWrong);
    } finally {
      setLoading(false);
    }
  }

  function switchToLogin() {
    close();
    setTimeout(openLogin, 150);
  }

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={close}
        aria-hidden="true"
      />

      {/* Card */}
      <div className="relative w-full max-w-lg rounded-t-2xl sm:rounded-2xl bg-white shadow-2xl ring-1 ring-black/5 max-h-[92vh] sm:max-h-[92vh] h-[92vh] sm:h-auto flex flex-col">

        {/* Close button */}
        <button
          onClick={close}
          className="absolute right-4 top-4 z-10 rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600 transition-colors"
          aria-label="Close"
        >
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>

        {/* ── Sticky header (form only) ── */}
        {step === "form" && (
          <div className="flex-shrink-0 px-5 sm:px-8 pt-6 sm:pt-7 pb-4 border-b border-gray-100">
            <h2 className="text-lg sm:text-xl font-bold text-gray-900 text-center pr-6">{t.registerTitle}</h2>
          </div>
        )}

        {/* ── Scrollable body ── */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-8 py-5">

          {step === "form" ? (
            <form id="register-form" onSubmit={handleSubmit} className="space-y-5">

              {/* Selected plan banner */}
              {selectedPlan && (
                <div className="flex items-center gap-3 rounded-xl bg-red-50 border border-red-100 px-4 py-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#E80819] shrink-0">
                    <svg className="h-4.5 w-4.5 text-white" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09zM18.259 8.715L18 9.75l-.259-1.035a3.375 3.375 0 00-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 002.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 002.455 2.456L21.75 6l-1.036.259a3.375 3.375 0 00-2.455 2.456z" />
                    </svg>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-[#E80819]">{selectedPlan.name}</p>
                    <p className="text-xs text-[#E80819]">
                      {selectedPlan.discount > 0
                        ? Math.round(selectedPlan.monthlyPrice * (1 - selectedPlan.discount / 100)).toLocaleString()
                        : selectedPlan.monthlyPrice.toLocaleString()
                      } MKD/{t.perMonth ?? 'mo'}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-red-100 px-2.5 py-0.5 text-[10px] font-bold text-[#E80819] uppercase">
                    {t.selectedLabel ?? 'Selected'}
                  </span>
                </div>
              )}

              {/* Owner section */}
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-widest text-gray-400 mb-3">
                  {t.ownerDetails}
                </p>
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <Field label={t.firstName}>
                      <input
                        ref={firstRef}
                        type="text"
                        value={form.firstName}
                        onChange={set("firstName")}
                        required
                        className={INPUT_CLS}
                      />
                    </Field>
                    <Field label={t.lastName}>
                      <input
                        type="text"
                        value={form.lastName}
                        onChange={set("lastName")}
                        required
                        className={INPUT_CLS}
                      />
                    </Field>
                  </div>

                  <Field label={t.email}>
                    <input
                      type="email"
                      value={form.email}
                      onChange={set("email")}
                      required
                      placeholder="you@example.com"
                      className={INPUT_CLS}
                    />
                  </Field>

                  <Field label={t.phoneLabel} hint={t.phoneFormatHint}>
                    <input
                      type="tel"
                      inputMode="numeric"
                      value={form.phone}
                      onChange={setPhone("phone")}
                      required
                      placeholder="07XXXXXXX"
                      className={INPUT_CLS}
                    />
                  </Field>
                </div>
              </div>

              {/* Business section */}
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-widest text-gray-400 mb-3">
                  {t.businessDetails}
                </p>
                <div className="space-y-3">
                  <Field label={t.businessName}>
                    <input
                      type="text"
                      value={form.businessName}
                      onChange={set("businessName")}
                      required
                      className={INPUT_CLS}
                    />
                  </Field>

                  <div className="grid grid-cols-2 gap-3">
                    <Field label={t.address}>
                      <input
                        type="text"
                        value={form.address}
                        onChange={set("address")}
                        required
                        className={INPUT_CLS}
                      />
                    </Field>
                    <Field label={t.city}>
                      <select
                        value={form.city}
                        onChange={setCity}
                        required
                        className={SELECT_CLS}
                      >
                        <option value="">{t.selectCity}</option>
                        {CITIES.map((c) => (
                          <option key={c.value} value={c.value}>
                            {c[lang as "mk" | "en" | "sq"]}
                          </option>
                        ))}
                      </select>
                    </Field>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <Field label={t.ebmsLabel} hint={t.ebmsFormatHint}>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={form.ebms}
                        onChange={setDigits("ebms", 7)}
                        required
                        placeholder="XXXXXXX"
                        className={INPUT_CLS}
                      />
                    </Field>
                    <Field label={t.edbsLabel} hint={t.edbsFormatHint}>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={form.edbs}
                        onChange={setDigits("edbs", 13)}
                        required
                        placeholder="XXXXXXXXXXXXX"
                        className={INPUT_CLS}
                      />
                    </Field>
                  </div>

                  <Field label={t.businessPhone} hint={t.phoneFormatHint}>
                    <input
                      type="tel"
                      inputMode="numeric"
                      value={form.businessPhone}
                      onChange={setPhone("businessPhone")}
                      required
                      placeholder="07XXXXXXX"
                      className={INPUT_CLS}
                    />
                  </Field>

                  <Field label={t.businessEmail}>
                    <input
                      type="email"
                      value={form.businessEmail}
                      onChange={set("businessEmail")}
                      required
                      placeholder="business@example.com"
                      className={INPUT_CLS}
                    />
                  </Field>

                  <Field label={t.password} hint={t.passwordHint}>
                    <div className="relative">
                      <input
                        type={showPassword ? "text" : "password"}
                        value={form.password}
                        onChange={set("password")}
                        required
                        placeholder="••••••••"
                        className={`${INPUT_CLS} pr-10`}
                      />
                      <button
                        type="button"
                        tabIndex={-1}
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                        aria-label={showPassword ? "Hide password" : "Show password"}
                      >
                        {showPassword ? (
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                          </svg>
                        ) : (
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                          </svg>
                        )}
                      </button>
                    </div>
                  </Field>

                  {/* ── Logo upload ── */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">
                      {t.logoLabel}
                      <span className="ml-1.5 text-xs font-normal text-gray-400">({t.optional})</span>
                    </label>
                    <input
                      ref={logoInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleLogoChange}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => logoInputRef.current?.click()}
                      className="relative flex w-full items-center gap-4 rounded-xl border-2 border-dashed border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-500 hover:border-red-300 hover:bg-red-50/30 transition-colors"
                    >
                      {logoPreview ? (
                        <>
                          <img
                            src={logoPreview}
                            alt="Logo preview"
                            className="h-12 w-12 rounded-lg object-cover flex-shrink-0 ring-1 ring-gray-200"
                          />
                          <span className="text-gray-600 font-medium truncate">
                            {logoFile?.name}
                          </span>
                          <span
                            role="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setLogoFile(null);
                              setLogoPreview(null);
                              if (logoInputRef.current) logoInputRef.current.value = "";
                            }}
                            className="ml-auto flex-shrink-0 rounded-lg p-1 text-gray-400 hover:bg-gray-200 hover:text-gray-600 transition-colors"
                          >
                            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                            </svg>
                          </span>
                        </>
                      ) : (
                        <>
                          <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-lg bg-white ring-1 ring-gray-200">
                            <svg className="h-5 w-5 text-gray-400" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5zm10.5-11.25h.008v.008h-.008V8.25zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z" />
                            </svg>
                          </div>
                          <div className="text-left">
                            <p className="font-medium text-gray-600">{t.logoUploadCta}</p>
                            <p className="text-xs text-gray-400 mt-0.5">{t.logoHint}</p>
                          </div>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {error && (
                <p className="rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-600">{error}</p>
              )}
            </form>

          ) : (
            /* ── Success screen ── */
            <div className="text-center py-8">
              <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100">
                <svg
                  className="h-8 w-8 text-emerald-600"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth={2}
                  stroke="currentColor"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                </svg>
              </div>
              <h2 className="text-xl font-bold text-gray-900">{t.applicationSubmittedTitle}</h2>
              <p className="mt-3 text-sm text-gray-500 max-w-xs mx-auto leading-relaxed">
                {t.applicationSubmittedDesc}
              </p>
            </div>
          )}
        </div>

        {/* ── Sticky footer (form only) ── */}
        {step === "form" && (
          <div className="flex-shrink-0 px-5 sm:px-8 pb-6 sm:pb-7 pt-4 border-t border-gray-100 space-y-3 safe-pb">
            <button
              type="submit"
              form="register-form"
              disabled={loading || !canSubmit}
              className="w-full rounded-xl bg-[#E80819] py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#cc0614] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {loading ? "..." : t.submitApplication}
            </button>

            <p className="text-center text-sm text-gray-500">
              {t.alreadyRegistered}{" "}
              <button
                type="button"
                onClick={switchToLogin}
                className="font-semibold text-[#E80819] hover:text-[#cc0614] transition-colors"
              >
                {t.signIn}
              </button>
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
