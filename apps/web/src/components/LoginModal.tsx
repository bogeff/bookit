"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { useLoginModal } from "@/contexts/LoginModalContext";
import { glow, shade } from "@/lib/ns";

const ROLE_HOME: Record<string, string> = {
  internalAdmin: "/internal/dashboard",
  internalManager: "/internal/dashboard",
  clientAdmin: "/client/dashboard",
  clientManager: "/client/schedule",
  user: "/user/bookings",
};

type Step = "form" | "2fa" | "forgot";

const EMPTY_CODE = ["", "", "", "", "", ""];

const fieldLabel = "flex flex-col gap-2 text-left text-[13px] font-semibold text-ink-3";
const fieldInput =
  "h-[50px] w-full rounded-[13px] border bg-field px-4 text-base font-medium text-ink outline-none transition-[border-color,box-shadow] duration-200 focus:border-accent-2 focus:shadow-[0_0_0_4px_rgb(232_8_25/calc(.18*var(--ns-glow)))] disabled:cursor-not-allowed disabled:opacity-60 min-[860px]:text-[15px]";
const errorBorder = "border-[rgb(255_74_87/.6)]";
const primaryButton =
  "ns-btn-primary flex h-[52px] items-center justify-center gap-2.5 whitespace-nowrap rounded-[14px] text-[15.5px] font-bold disabled:cursor-not-allowed";
const textButton = "self-center text-sm font-semibold text-muted transition-colors hover:text-ink";

function Spinner({ large = false }: { large?: boolean }) {
  return (
    <span
      className={`inline-block flex-none animate-spin rounded-full border-line/[.18] ${
        large ? "h-[34px] w-[34px] border-[3px] border-t-accent" : "h-4 w-4 border-2 border-t-white"
      }`}
    />
  );
}

function ErrorBox({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="rounded-xl border border-[rgb(255_74_87/.35)] px-3.5 py-[11px] text-left text-sm text-danger-2"
      style={{ background: glow(0.1) }}
    >
      {message}
    </div>
  );
}

export function LoginModal() {
  const { isOpen, close, initialStep } = useLoginModal();
  const { t } = useLanguage();

  const [step, setStep] = useState<Step>("form");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);

  // 2FA state
  const [twoFACode, setTwoFACode] = useState(EMPTY_CODE);
  const [twoFAToken, setTwoFAToken] = useState("");
  const [trustDevice, setTrustDevice] = useState(false);
  const [trustDays, setTrustDays] = useState(14);
  const codeRefs = useRef<(HTMLInputElement | null)[]>([]);
  // Guards against a second verify firing before the loading state re-renders
  const verifyingRef = useRef(false);

  // Close on Escape — except mid-request
  useEffect(() => {
    if (!isOpen) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape" && !loading) close();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isOpen, loading, close]);

  // Focus email on open; reset form on close
  useEffect(() => {
    if (isOpen) {
      setStep(initialStep === "forgot" ? "forgot" : "form");
      setTimeout(() => emailRef.current?.focus(), 50);
    } else {
      setStep("form");
      setEmail("");
      setPassword("");
      setShowPassword(false);
      setError(null);
      setResetSent(false);
      setTwoFACode(EMPTY_CODE);
      setTwoFAToken("");
      setTrustDevice(false);
      setTrustDays(14);
    }
  }, [isOpen, initialStep]);

  // When switching to 2FA screen, focus first code input
  useEffect(() => {
    if (step === "2fa") {
      setTimeout(() => codeRefs.current[0]?.focus(), 80);
    }
  }, [step]);

  // Prevent body scroll when open
  useEffect(() => {
    document.body.style.overflow = isOpen ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [isOpen]);

  function navigateAfterLogin(userData: { firstName?: string; lastName?: string; role: string }) {
    try {
      localStorage.setItem("calendra_user", JSON.stringify({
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
        setTwoFAToken(json.data.tempToken ?? "");
        setTrustDays(json.data.trustedDeviceDays ?? 14);
        setStep("2fa");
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
    if (verifyingRef.current) return;
    verifyingRef.current = true;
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
        setError(t.invalidCode ?? "Invalid code");
        setTwoFACode(EMPTY_CODE);
        setTimeout(() => codeRefs.current[0]?.focus(), 50);
        return;
      }
      navigateAfterLogin(json.data.user);
    } catch {
      setError(t.somethingWentWrong);
    } finally {
      verifyingRef.current = false;
      setLoading(false);
    }
  }

  function handleCodeChange(index: number, value: string) {
    if (!/^\d*$/.test(value)) return;
    const digit = value.slice(-1);
    const newCode = [...twoFACode];
    newCode[index] = digit;
    setTwoFACode(newCode);
    setError(null);
    if (digit && index < 5) {
      codeRefs.current[index + 1]?.focus();
    }
    // Auto-submit as soon as all six are in, whichever cell was filled last
    if (newCode.every((d) => d !== "")) {
      verify2FA(newCode.join(""));
    }
  }

  function handleCodeKeyDown(index: number, e: React.KeyboardEvent) {
    if (e.key === "Backspace" && !twoFACode[index] && index > 0) {
      codeRefs.current[index - 1]?.focus();
    }
  }

  function handlePaste(e: React.ClipboardEvent) {
    const text = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    if (text.length === 6) {
      e.preventDefault();
      setTwoFACode(text.split(""));
      verify2FA(text);
    }
  }

  async function handleForgotSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email) return;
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
      setResetSent(true);
    } catch {
      setError(t.somethingWentWrong);
    } finally {
      setLoading(false);
    }
  }

  function backToForm() {
    setStep("form");
    setError(null);
    setTwoFACode(EMPTY_CODE);
    setTrustDevice(false);
    setResetSent(false);
    setTimeout(() => emailRef.current?.focus(), 60);
  }

  const signingInLabel = t.signingIn ?? "Signing in…";

  // Sign-in overlay — shown after successful login while browser is navigating
  if (redirecting) {
    return (
      <div className="ns-root fixed inset-0 z-[9999] flex flex-col items-center justify-center gap-4 bg-bg/[.88] text-ink backdrop-blur-[10px]">
        <Spinner large />
        <p className="m-0 text-[15px] font-bold">{signingInLabel}</p>
      </div>
    );
  }

  if (!isOpen) return null;

  const title = t.signInToYourAccount;
  const submitDisabled = loading || !email || !password;

  return (
    <div className="ns-root fixed inset-0 z-[200] flex items-end justify-center text-ink min-[860px]:items-center min-[860px]:p-5">
      {/* Backdrop */}
      <div
        data-testid="login-backdrop"
        className="absolute inset-0 backdrop-blur-[10px]"
        style={{ background: "rgb(var(--ns-scrim) / calc(.74 * var(--ns-scrim-k)))" }}
        onClick={() => { if (!loading) close(); }}
        aria-hidden="true"
      />

      {/* Dialog — a bottom sheet on narrow screens */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="safe-pb relative max-h-[92vh] w-full max-w-[440px] overflow-y-auto overflow-x-hidden rounded-t-[26px] border border-line/[.12] bg-gradient-to-b from-surface-hi to-surface-lo min-[860px]:rounded-[26px]"
        style={{
          boxShadow: `0 0 0 1px ${glow(0.1)}, 0 40px 120px -36px ${glow(0.6)}, 0 30px 60px -30px ${shade(0.9)}`,
        }}
      >
        {/* Red glow at the top. It is wider than the dialog, so it sits in its
            own clipping box rather than widening the dialog's scroll area. */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[130px] overflow-clip">
          <div
            className="absolute -top-[230px] left-1/2 h-[360px] w-[520px] -translate-x-1/2 rounded-full"
            style={{ background: `radial-gradient(closest-side, ${glow(0.32)}, transparent)` }}
          />
        </div>

        {/* Close button — hidden while a request is in flight so the user
            can't bail out mid-verification (task 5) */}
        {!loading && (
          <button
            type="button"
            onClick={close}
            aria-label={t.close ?? "Close"}
            className="absolute right-3.5 top-3.5 z-[4] grid h-[38px] w-[38px] place-items-center rounded-[11px] text-[22px] leading-none text-muted transition-colors hover:bg-line/[.07] hover:text-ink"
          >
            ×
          </button>
        )}

        <div className="relative px-[clamp(22px,5vw,36px)] pb-7 pt-[38px]">
          {step === "form" && (
            /* ── Email / password form ──────────────────────────── */
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <div className="mb-1.5 flex flex-col items-center gap-3.5 text-center">
                <Image
                  src="/calendra-mark.png"
                  alt=""
                  width={46}
                  height={46}
                  className="h-[46px] w-[46px]"
                  style={{ filter: `drop-shadow(0 0 18px ${glow(0.6)})` }}
                />
                <h2 className="m-0 text-balance text-[22px] font-extrabold leading-[1.2] tracking-[-0.025em]">{title}</h2>
              </div>

              <label className={fieldLabel}>
                {t.email}
                <input
                  ref={emailRef}
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => { setEmail(e.target.value); setError(null); }}
                  placeholder="you@example.com"
                  required
                  disabled={loading}
                  className={`${fieldInput} ${error ? errorBorder : "border-line/[.12]"}`}
                />
              </label>

              <label className={fieldLabel}>
                {t.password}
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => { setPassword(e.target.value); setError(null); }}
                    placeholder="••••••••"
                    required
                    disabled={loading}
                    className={`${fieldInput} pr-[92px] ${error ? errorBorder : "border-line/[.12]"}`}
                  />
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2 top-2 h-[34px] rounded-[9px] px-2.5 font-jetbrains text-[11px] font-semibold uppercase tracking-[.08em] text-muted transition-colors hover:bg-line/[.06] hover:text-ink"
                  >
                    {showPassword ? (t.hidePasswordShort ?? "Hide") : (t.showPasswordShort ?? "Show")}
                  </button>
                </div>
              </label>

              {error && <ErrorBox message={error} />}

              <div className="-mt-1 flex justify-end">
                <button
                  type="button"
                  onClick={() => { setStep("forgot"); setError(null); setResetSent(false); }}
                  className="whitespace-nowrap text-[13.5px] font-semibold text-link transition-colors hover:text-ink"
                >
                  {t.forgotPassword ?? "Forgot password?"}
                </button>
              </div>

              <button
                type="submit"
                disabled={submitDisabled}
                className={`${primaryButton} ${submitDisabled && !loading ? "opacity-50" : ""}`}
              >
                {loading && <Spinner />}
                {loading ? signingInLabel : t.loginSubmit}
              </button>

              <div className="mt-1 flex flex-wrap justify-center gap-1.5 border-t border-line/[.08] pt-[18px] text-sm text-muted">
                <span>{t.noAccountYet ?? "No account yet?"}</span>
                <Link href="/book/calendra" onClick={close} className="font-bold text-link transition-colors hover:text-accent-2">
                  {t.bookADemo ?? "Book a demo"}
                </Link>
              </div>
            </form>
          )}

          {step === "2fa" && (
            /* ── 2FA code entry ─────────────────────────────────── */
            <>
              <div className="flex flex-col items-center gap-[18px] text-center">
                <span
                  className="grid h-14 w-14 place-items-center rounded-2xl border border-[rgb(255_74_87/.35)] font-jetbrains text-[13px] font-semibold leading-none text-link"
                  style={{ background: glow(0.12), boxShadow: `0 0 30px ${glow(0.35)}` }}
                >
                  2FA
                </span>
                <div>
                  <h2 className="m-0 text-balance text-[21px] font-extrabold leading-[1.25] tracking-[-0.02em]">
                    {t.twoFactorTitle ?? "Two-factor authentication"}
                  </h2>
                  <p className="mb-0 mt-2 text-[14.5px] leading-[1.55] text-muted">
                    {t.twoFactorDesc ?? "Enter the 6-digit code from your authenticator app"}
                  </p>
                </div>

                <div className="grid w-full grid-cols-[repeat(6,minmax(0,50px))] justify-center gap-2" onPaste={handlePaste}>
                  {twoFACode.map((digit, i) => (
                    <input
                      key={i}
                      ref={(el) => { codeRefs.current[i] = el; }}
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={1}
                      value={digit}
                      onChange={(e) => handleCodeChange(i, e.target.value)}
                      onKeyDown={(e) => handleCodeKeyDown(i, e)}
                      disabled={loading}
                      readOnly={loading}
                      aria-label={`${i + 1} / 6`}
                      className={`h-[58px] w-full rounded-[13px] border bg-field p-0 text-center font-jetbrains text-2xl font-semibold text-ink outline-none transition-[border-color,box-shadow] duration-150 focus:border-accent-2 focus:shadow-[0_0_0_4px_rgb(232_8_25/calc(.18*var(--ns-glow)))] disabled:cursor-not-allowed disabled:opacity-60 ${
                        error ? errorBorder : digit ? "border-[rgb(255_74_87/.55)]" : "border-line/[.14]"
                      }`}
                      style={digit && !error ? { boxShadow: `0 0 18px -6px ${glow(0.7)}` } : undefined}
                    />
                  ))}
                </div>

                <button
                  type="button"
                  role="checkbox"
                  aria-checked={trustDevice}
                  onClick={() => setTrustDevice((v) => !v)}
                  disabled={loading}
                  className="inline-flex select-none items-center gap-2.5 text-sm text-ink-2 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <span
                    aria-hidden="true"
                    className={`grid h-5 w-5 flex-none place-items-center rounded-md border-[1.5px] text-xs font-extrabold text-white ${
                      trustDevice ? "border-brand bg-brand" : "border-line/30"
                    }`}
                  >
                    {trustDevice ? "✓" : ""}
                  </span>
                  {(t.trustDeviceForDays ?? "Trust this device for {days} days").replace("{days}", String(trustDays))}
                </button>

                {error && <ErrorBox message={error} />}

                {!loading && (
                  <button type="button" onClick={backToForm} className={textButton}>
                    <span aria-hidden="true">← </span>
                    {t.backToLogin ?? "Back to login"}
                  </button>
                )}
              </div>

              {/* Full freeze overlay while verifying — task 5 */}
              {loading && (
                <div className="absolute inset-0 z-[3] flex flex-col items-center justify-center gap-3.5 bg-surface-lo/80 backdrop-blur-[3px]">
                  <Spinner large />
                  <span className="text-sm font-bold">{signingInLabel}</span>
                </div>
              )}
            </>
          )}

          {step === "forgot" && (
            /* ── Forgot password ────────────────────────────────── */
            <form onSubmit={handleForgotSubmit} className="flex flex-col gap-4">
              <div className="text-center">
                <h2 className="m-0 text-balance text-[21px] font-extrabold leading-[1.25] tracking-[-0.02em]">
                  {t.forgotPasswordTitle ?? "Reset your password"}
                </h2>
                <p className="mb-0 mt-2 text-[14.5px] leading-[1.55] text-muted">
                  {t.forgotPasswordDesc ?? "Enter your email and we’ll send you a link to set a new password."}
                </p>
              </div>

              {resetSent ? (
                <div
                  role="status"
                  className="rounded-xl border border-[rgb(79_214_156/.3)] bg-[rgb(79_214_156/.1)] px-4 py-3.5 text-sm leading-[1.5] text-ok"
                >
                  ✓ {(t.resetLinkOnItsWay ?? "If an account exists for {email}, the link is on its way.").replace("{email}", email || "—")}
                </div>
              ) : (
                <>
                  <label className={fieldLabel}>
                    {t.email}
                    <input
                      ref={emailRef}
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => { setEmail(e.target.value); setError(null); }}
                      placeholder="you@example.com"
                      required
                      disabled={loading}
                      className={`${fieldInput} border-line/[.12]`}
                    />
                  </label>

                  {error && <ErrorBox message={error} />}

                  <button
                    type="submit"
                    disabled={loading || !email}
                    className={`${primaryButton} ${!email && !loading ? "opacity-50" : ""}`}
                  >
                    {loading && <Spinner />}
                    {t.sendLink ?? "Send link"}
                  </button>
                </>
              )}

              {!loading && (
                <button type="button" onClick={backToForm} className={textButton}>
                  <span aria-hidden="true">← </span>
                  {t.backToLogin ?? "Back to login"}
                </button>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
