"use client";

import { useState, useRef } from "react";
import Link from "next/link";
import { useLanguage } from "@/contexts/LanguageContext";
import { useLoginModal } from "@/contexts/LoginModalContext";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

type Step = "phone" | "otp" | "success";

export function SignupForm() {
  const { t, lang, setLang } = useLanguage();
  const { open: openLogin } = useLoginModal();
  const [step, setStep] = useState<Step>("phone");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const codeRef = useRef<HTMLInputElement>(null);

  async function handleSendCode(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/v1/public/otp/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.error?.message ?? t.somethingWentWrong);
        return;
      }
      setStep("otp");
      setTimeout(() => codeRef.current?.focus(), 100);
    } catch {
      setError(t.somethingWentWrong);
    } finally {
      setLoading(false);
    }
  }

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/v1/public/otp/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, code }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.error?.message ?? t.invalidCode);
        return;
      }
      setStep("success");
    } catch {
      setError(t.somethingWentWrong);
    } finally {
      setLoading(false);
    }
  }

  async function handleResend() {
    setError(null);
    setLoading(true);
    try {
      await fetch(`${API_URL}/api/v1/public/otp/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone }),
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="w-full max-w-md">
      {/* Language toggle */}
      <div className="flex justify-end mb-6 gap-1">
        {(["mk", "en", "sq"] as const).map((l) => (
          <button
            key={l}
            onClick={() => setLang(l)}
            className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
              lang === l ? "bg-indigo-900 text-white" : "text-gray-400 hover:text-gray-700"
            }`}
          >
            {l.toUpperCase()}
          </button>
        ))}
      </div>

      {/* Logo */}
      <div className="text-center mb-8">
        <Link href="/" className="inline-flex items-center gap-2 mb-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-900">
            <svg className="h-6 w-6 text-white" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 9v7.5" />
            </svg>
          </div>
          <span className="text-2xl font-bold text-gray-900 tracking-tight">BookIt</span>
        </Link>

        {step !== "success" && (
          <>
            <h1 className="text-2xl font-bold text-gray-900">{t.signupTitle}</h1>
            <p className="mt-2 text-sm text-gray-500">{t.signupSubtitle}</p>
          </>
        )}
      </div>

      <div className="rounded-2xl bg-white p-8 shadow-sm ring-1 ring-gray-200">
        {/* ── Step 1: Phone ── */}
        {step === "phone" && (
          <form onSubmit={handleSendCode} className="space-y-5">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                {t.phoneLabel}
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder={t.phonePlaceholder}
                required
                className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 transition-colors"
              />
            </div>

            {error && (
              <p className="rounded-xl bg-red-50 px-4 py-2.5 text-sm text-red-600">{error}</p>
            )}

            <button
              type="submit"
              disabled={loading || !phone}
              className="w-full rounded-xl bg-indigo-900 py-3 text-sm font-semibold text-white shadow-sm hover:bg-indigo-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {loading ? "..." : t.sendCode}
            </button>

            <p className="text-center text-sm text-gray-500">
              {t.alreadyHaveAccount}{" "}
              <button onClick={openLogin} className="font-semibold text-indigo-800 hover:text-indigo-700">
                {t.signIn}
              </button>
            </p>
          </form>
        )}

        {/* ── Step 2: OTP ── */}
        {step === "otp" && (
          <form onSubmit={handleVerify} className="space-y-5">
            <div className="text-center mb-4">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-indigo-50">
                <svg className="h-6 w-6 text-indigo-600" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 1.5H8.25A2.25 2.25 0 006 3.75v16.5a2.25 2.25 0 002.25 2.25h7.5A2.25 2.25 0 0018 20.25V3.75a2.25 2.25 0 00-2.25-2.25H13.5m-3 0V3h3V1.5m-3 0h3m-3 18.75h3" />
                </svg>
              </div>
              <h2 className="font-semibold text-gray-900">{t.enterCodeTitle}</h2>
              <p className="mt-1 text-sm text-gray-500">{t.enterCodeDesc}</p>
              <p className="mt-0.5 text-sm font-medium text-gray-700">{phone}</p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                {t.codeLabel}
              </label>
              <input
                ref={codeRef}
                type="text"
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="000000"
                required
                className="w-full rounded-xl border border-gray-200 px-4 py-3 text-center text-2xl font-mono tracking-[0.5em] focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 transition-colors"
              />
            </div>

            {error && (
              <p className="rounded-xl bg-red-50 px-4 py-2.5 text-sm text-red-600">{error}</p>
            )}

            <button
              type="submit"
              disabled={loading || code.length !== 6}
              className="w-full rounded-xl bg-indigo-900 py-3 text-sm font-semibold text-white shadow-sm hover:bg-indigo-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {loading ? "..." : t.verifyAndContinue}
            </button>

            <div className="flex items-center justify-between text-sm">
              <button
                type="button"
                onClick={() => { setStep("phone"); setCode(""); setError(null); }}
                className="text-gray-400 hover:text-gray-700 transition-colors"
              >
                ← {t.back}
              </button>
              <button
                type="button"
                onClick={handleResend}
                disabled={loading}
                className="text-indigo-800 hover:text-indigo-700 font-medium disabled:opacity-50 transition-colors"
              >
                {t.resendCode}
              </button>
            </div>
          </form>
        )}

        {/* ── Step 3: Success ── */}
        {step === "success" && (
          <div className="text-center py-4">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50">
              <svg className="h-8 w-8 text-emerald-600" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
              </svg>
            </div>
            <h2 className="text-xl font-bold text-gray-900">{t.signupSuccessTitle}</h2>
            <p className="mt-2 text-sm text-gray-500 max-w-xs mx-auto">{t.signupSuccessDesc}</p>
            <Link
              href="/#browse"
              className="mt-6 inline-flex items-center gap-2 rounded-xl bg-indigo-900 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-indigo-800 transition-colors"
            >
              {t.browseBusinesses}
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
