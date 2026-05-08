"use client";

import { useEffect, useRef, useState } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { useForgotPasswordModal } from "@/contexts/ForgotPasswordModalContext";
import { useLoginModal } from "@/contexts/LoginModalContext";

export function ForgotPasswordModal() {
  const { isOpen, close } = useForgotPasswordModal();
  const { t } = useLanguage();
  const { open: openLogin } = useLoginModal();

  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isOpen, close]);

  // Focus + reset on open/close
  useEffect(() => {
    if (isOpen) {
      setSuccess(false);
      setEmail("");
      setError(null);
      setTimeout(() => emailRef.current?.focus(), 50);
    }
  }, [isOpen]);

  // Body scroll lock
  useEffect(() => {
    document.body.style.overflow = isOpen ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [isOpen]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.error?.message ?? t.somethingWentWrong);
        return;
      }
      setSuccess(true);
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
      <div className="relative w-full max-w-md rounded-t-2xl sm:rounded-2xl bg-white shadow-2xl ring-1 ring-black/5 max-h-[92vh] overflow-y-auto safe-pb">
        {/* Close button */}
        <button
          onClick={close}
          className="absolute right-4 top-4 rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-600 transition-colors"
          aria-label="Close"
        >
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>

        <div className="p-6 sm:p-8">
          {success ? (
            /* ── Success screen ── */
            <div className="text-center py-2">
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100">
                <svg className="h-7 w-7 text-emerald-600" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21.75 9v.906a2.25 2.25 0 01-1.183 1.981l-6.478 3.488M2.25 9v.906a2.25 2.25 0 001.183 1.981l6.478 3.488m8.839 2.51l-4.66-2.51m0 0l-1.023-.55a2.25 2.25 0 00-2.134 0l-1.022.55m0 0l-4.661 2.51m16.5 1.615a2.25 2.25 0 01-2.25 2.25h-15a2.25 2.25 0 01-2.25-2.25V8.844a2.25 2.25 0 011.183-1.98l7.5-4.04a2.25 2.25 0 012.134 0l7.5 4.04a2.25 2.25 0 011.183 1.98V19.5z" />
                </svg>
              </div>
              <h2 className="text-lg font-bold text-gray-900">{t.checkYourEmail}</h2>
              <p className="mt-2 text-sm text-gray-500 leading-relaxed">{t.resetLinkSent}</p>
              <button
                onClick={switchToLogin}
                className="mt-6 text-sm font-semibold text-indigo-800 hover:text-indigo-700 transition-colors"
              >
                ← {t.backToLogin}
              </button>
            </div>
          ) : (
            /* ── Form ── */
            <>
              <div className="mb-6 text-center">
                <h2 className="text-xl font-bold text-gray-900">{t.resetPassword}</h2>
                <p className="mt-1.5 text-sm text-gray-500 leading-relaxed">{t.enterEmailResetDescription}</p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">{t.email}</label>
                  <input
                    ref={emailRef}
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    required
                    className="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 transition-colors"
                  />
                </div>

                {error && (
                  <p className="rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-600">{error}</p>
                )}

                <button
                  type="submit"
                  disabled={loading || !email}
                  className="w-full rounded-xl bg-indigo-900 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  {loading ? "..." : t.sendResetLink}
                </button>
              </form>

              <div className="mt-5 text-center">
                <button
                  onClick={switchToLogin}
                  className="text-sm font-semibold text-indigo-800 hover:text-indigo-700 transition-colors"
                >
                  ← {t.backToLogin}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
