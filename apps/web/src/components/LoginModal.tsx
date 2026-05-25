"use client";

import { useEffect, useRef, useState } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { useLoginModal } from "@/contexts/LoginModalContext";
import { useRegisterModal } from "@/contexts/RegisterModalContext";
import { useForgotPasswordModal } from "@/contexts/ForgotPasswordModalContext";

const ROLE_HOME: Record<string, string> = {
  internalAdmin: "/internal/dashboard",
  internalManager: "/internal/dashboard",
  clientAdmin: "/client/dashboard",
  clientManager: "/client/schedule",
  user: "/user/bookings",
};

export function LoginModal() {
  const { isOpen, close } = useLoginModal();
  const { t } = useLanguage();
  const { open: openRegister } = useRegisterModal();
  const { open: openForgotPassword } = useForgotPasswordModal();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);

  // 2FA state
  const [needs2FA, setNeeds2FA] = useState(false);
  const [twoFACode, setTwoFACode] = useState(['', '', '', '', '', '']);
  const [twoFAToken, setTwoFAToken] = useState('');
  const [trustDevice, setTrustDevice] = useState(false);
  const [trustDays, setTrustDays] = useState(14);
  const codeRefs = useRef<(HTMLInputElement | null)[]>([]);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") close();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isOpen, close]);

  // Focus email on open; reset form on close
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => emailRef.current?.focus(), 50);
    } else {
      setEmail("");
      setPassword("");
      setError(null);
      setNeeds2FA(false);
      setTwoFACode(['', '', '', '', '', '']);
      setTwoFAToken('');
      setTrustDevice(false);
      setTrustDays(14);
    }
  }, [isOpen]);

  // When switching to 2FA screen, focus first code input
  useEffect(() => {
    if (needs2FA) {
      setTimeout(() => codeRefs.current[0]?.focus(), 80);
    }
  }, [needs2FA]);

  // Prevent body scroll when open
  useEffect(() => {
    document.body.style.overflow = isOpen ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [isOpen]);

  function navigateAfterLogin(userData: { firstName?: string; lastName?: string; role: string }) {
    try {
      localStorage.setItem('calendra_user', JSON.stringify({
        firstName: userData.firstName,
        lastName: userData.lastName,
        role: userData.role,
      }));
    } catch { /* ignore */ }
    setRedirecting(true);
    close();
    const nextPath = new URLSearchParams(window.location.search).get("next");
    window.location.href = nextPath ?? ROLE_HOME[userData.role] ?? "/";
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(t.invalidEmailOrPassword);
        return;
      }

      if (json.data.requires2FA) {
        setTwoFAToken(json.data.tempToken ?? '');
        setTrustDays(json.data.trustedDeviceDays ?? 14);
        setNeeds2FA(true);
        return;
      }

      navigateAfterLogin(json.data.user);
    } catch {
      setError(t.somethingWentWrong);
    } finally {
      setLoading(false);
    }
  }

  async function verify2FA(code: string) {
    if (loading) return;
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/verify-2fa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tempToken: twoFAToken, code, trustDevice }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(t.invalidCode ?? 'Invalid code');
        setTwoFACode(['', '', '', '', '', '']);
        setTimeout(() => codeRefs.current[0]?.focus(), 50);
        return;
      }
      navigateAfterLogin(json.data.user);
    } catch {
      setError(t.somethingWentWrong);
    } finally {
      setLoading(false);
    }
  }

  function handleCodeChange(index: number, value: string) {
    if (!/^\d*$/.test(value)) return;
    const digit = value.slice(-1);
    const newCode = [...twoFACode];
    newCode[index] = digit;
    setTwoFACode(newCode);
    if (digit && index < 5) {
      codeRefs.current[index + 1]?.focus();
    }
    if (digit && index === 5 && newCode.every((d) => d !== '')) {
      verify2FA(newCode.join(''));
    } else if (newCode.every((d) => d !== '')) {
      verify2FA(newCode.join(''));
    }
  }

  function handleCodeKeyDown(index: number, e: React.KeyboardEvent) {
    if (e.key === 'Backspace' && !twoFACode[index] && index > 0) {
      codeRefs.current[index - 1]?.focus();
    }
  }

  function handlePaste(e: React.ClipboardEvent) {
    e.preventDefault();
    const text = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (text.length === 6) {
      setTwoFACode(text.split(''));
      verify2FA(text);
    }
  }

  // Sign-in overlay — shown after successful login while browser is navigating
  if (redirecting) {
    return (
      <div className="fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-white/80 backdrop-blur-md">
        <div className="flex flex-col items-center gap-4">
          <svg className="animate-spin h-10 w-10 text-[#E80819]" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-20" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" />
            <path className="opacity-90" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          <p className="text-base font-semibold text-gray-700 tracking-wide">
            {t.signingIn ?? 'Signing in…'}
          </p>
        </div>
      </div>
    );
  }

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={() => { if (!loading) close(); }}
        aria-hidden="true"
      />

      {/* Card */}
      <div className="relative w-full max-w-md rounded-t-2xl sm:rounded-2xl bg-white shadow-2xl ring-1 ring-black/5 max-h-[92vh] overflow-y-auto safe-pb">
        {/* Close button — hidden while we're verifying 2FA so the user can't
            bail out mid-flight (task 5) */}
        {!(needs2FA && loading) && (
          <button
            onClick={close}
            disabled={loading}
            className="absolute right-4 top-4 rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-600 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            aria-label="Close"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        )}

        <div className="p-6 sm:p-8">
          {needs2FA ? (
            /* ── 2FA code entry ─────────────────────────────────── */
            <div className="space-y-6 text-center">
              <div>
                <div className="w-14 h-14 rounded-full bg-red-50 flex items-center justify-center mx-auto mb-4">
                  <svg className="w-7 h-7 text-[#E80819]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                  </svg>
                </div>
                <h2 className="text-lg font-bold text-gray-900">{t.twoFactorTitle ?? 'Two-factor authentication'}</h2>
                <p className="text-sm text-gray-500 mt-1">{t.twoFactorDesc ?? 'Enter the 6-digit code from your authenticator app'}</p>
              </div>

              <div className="flex justify-center gap-2" onPaste={handlePaste}>
                {twoFACode.map((digit, i) => (
                  <input
                    key={i}
                    ref={(el) => { codeRefs.current[i] = el; }}
                    type="text"
                    inputMode="numeric"
                    maxLength={1}
                    value={digit}
                    onChange={(e) => handleCodeChange(i, e.target.value)}
                    onKeyDown={(e) => handleCodeKeyDown(i, e)}
                    disabled={loading}
                    readOnly={loading}
                    className="w-12 h-12 text-center text-xl font-bold rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-[#E80819] focus:border-transparent disabled:opacity-60 disabled:cursor-not-allowed"
                  />
                ))}
              </div>

              <label className={`flex items-center justify-center gap-2 select-none ${loading ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}>
                <input
                  type="checkbox"
                  checked={trustDevice}
                  onChange={(e) => setTrustDevice(e.target.checked)}
                  disabled={loading}
                  className="w-4 h-4 rounded border-gray-300 text-[#E80819] focus:ring-[#E80819]"
                />
                <span className="text-sm text-gray-600">
                  {(t.trustDeviceForDays ?? 'Trust this device for {days} days').replace('{days}', String(trustDays))}
                </span>
              </label>

              {error && (
                <p className="rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-600">{error}</p>
              )}

              {!loading && (
                <button
                  type="button"
                  onClick={() => { setNeeds2FA(false); setTwoFACode(['', '', '', '', '', '']); setError(null); setTrustDevice(false); }}
                  className="text-sm text-gray-500 hover:text-gray-700 transition-colors"
                >
                  {t.backToLogin ?? 'Back to login'}
                </button>
              )}

              {/* Full freeze overlay while verifying — task 5 */}
              {loading && (
                <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/70 backdrop-blur-[2px] rounded-t-2xl sm:rounded-2xl">
                  <div className="flex flex-col items-center gap-3">
                    <svg className="animate-spin h-8 w-8 text-[#E80819]" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-20" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" />
                      <path className="opacity-90" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    <p className="text-sm font-semibold text-gray-700">
                      {t.signingIn ?? 'Signing in…'}
                    </p>
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* ── Email / password form ──────────────────────────── */
            <>
              <div className="mb-6 text-center">
                <h2 className="text-xl font-bold text-gray-900">{t.signInToYourAccount}</h2>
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
                    disabled={loading}
                    className="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm focus:border-[#E80819] focus:outline-none focus:ring-2 focus:ring-[#E80819]/20 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">{t.password}</label>
                  <div className="relative">
                    <input
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      required
                      disabled={loading}
                      className="w-full rounded-xl border border-gray-200 px-4 py-2.5 pr-10 text-sm focus:border-[#E80819] focus:outline-none focus:ring-2 focus:ring-[#E80819]/20 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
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
                </div>

                {error && (
                  <p className="rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-600">{error}</p>
                )}

                <button
                  type="submit"
                  disabled={loading || !email || !password}
                  className="w-full rounded-xl bg-[#E80819] py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#cc0614] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  {loading ? "..." : t.loginSubmit}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
