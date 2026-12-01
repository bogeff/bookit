"use client";
import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/contexts/LanguageContext";
import { CodeInput } from "@/components/book/CodeInput";
import { formatLongDate } from "@/components/book/dates";
import {
  BookButton,
  BookCard,
  BookField,
  ErrorBox,
  NoticeBox,
  Spinner,
} from "@/components/book/ui";
import { glow, shade } from "@/lib/ns";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

type Step = "loading" | "details" | "otp" | "payment" | "confirmed";

interface ServiceDeposit {
  noShowDeposit: boolean;
  depositType: "fixed" | "percentage" | null;
  depositValue: number | null;
  price: number;
  name: string;
}

interface Props {
  businessSlug: string;
  serviceId: string;
  staffId: string;
  startTime: string;
}

function calcDepositAmount(price: number, type: "fixed" | "percentage", value: number): number {
  if (type === "percentage") return Math.round((price * value) / 100);
  return value;
}

/** Full-screen scrim shared by the conflict and confirmation dialogs. */
function Scrim() {
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-40 backdrop-blur-[10px]"
      style={{ background: "rgb(var(--ns-scrim) / calc(.74 * var(--ns-scrim-k)))" }}
    />
  );
}

function Dialog({ children, label }: { children: React.ReactNode; label: string }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-label={label}
        className="ns-root w-full max-w-sm space-y-4 rounded-[24px] border border-line/10 bg-[linear-gradient(180deg,rgb(var(--ns-surface-hi)),rgb(var(--ns-surface-lo)))] p-7 text-center text-ink"
        style={{ boxShadow: `0 40px 90px -30px ${shade(0.95)}, 0 0 60px -30px ${glow(0.6)}` }}
      >
        {children}
      </div>
    </div>
  );
}

export function ConfirmBooking({ businessSlug, serviceId, staffId, startTime }: Props) {
  const { t, lang } = useLanguage();
  const router = useRouter();

  const [step, setStep] = useState<Step>("loading");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Concurrency: the slot was booked by someone faster while this customer was
  // still finishing — surfaces as a blocking popup rather than inline text.
  const [slotTaken, setSlotTaken] = useState(false);
  const [serviceDeposit, setServiceDeposit] = useState<ServiceDeposit | null>(null);

  // Form fields
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [otpCode, setOtpCode] = useState("");

  // OTP lockout state
  const [otpFailCount, setOtpFailCount] = useState(0);
  const [otpCooldown, setOtpCooldown] = useState(0); // seconds remaining
  const cooldownRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Booking result
  const [bookingToken, setBookingToken] = useState("");
  const [depositCharged, setDepositCharged] = useState<number | null>(null);
  const [codeCopied, setCodeCopied] = useState(false);

  // ── Fetch service deposit info on mount ────────────────────────────────────
  useEffect(() => {
    fetch(`${API_URL}/api/v1/public/businesses/${businessSlug}`)
      .then((r) => r.json())
      .then((json) => {
        if (json.success) {
          const svc = json.data?.services?.find((s: { id: string }) => s.id === serviceId);
          if (svc) {
            setServiceDeposit({
              noShowDeposit: svc.noShowDeposit ?? false,
              depositType: svc.depositType ?? null,
              depositValue: svc.depositValue != null ? Number(svc.depositValue) : null,
              price: Number(svc.price),
              name: svc.name,
            });
          }
        }
      })
      .catch(() => {})
      .finally(() => setStep("details"));
  }, [businessSlug, serviceId]);

  useEffect(() => () => {
    if (cooldownRef.current) clearInterval(cooldownRef.current);
  }, []);

  // Only letters (Latin + Cyrillic) and spaces, max 30 chars
  const nameValid = /^[\p{L}\s]{1,30}$/u.test(name.trim());
  // Exactly 9 digits starting with 07
  const phoneValid = /^07\d{7}$/.test(phone);

  // ── OTP flow ────────────────────────────────────────────────────────────────
  async function handleSendOtp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!nameValid) { setError(t.invalidName ?? "Full name must contain only letters, max 30 characters."); return; }
    if (!phoneValid) { setError(t.invalidPhone ?? "Phone must be exactly 9 digits and start with 07."); return; }
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/v1/public/otp/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(t.somethingWentWrong);
        return;
      }
      setStep("otp");
    } catch {
      setError(t.somethingWentWrong);
    } finally {
      setLoading(false);
    }
  }

  function startCooldown() {
    if (cooldownRef.current) clearInterval(cooldownRef.current);
    setOtpCooldown(59);
    cooldownRef.current = setInterval(() => {
      setOtpCooldown((s) => {
        if (s <= 1) {
          clearInterval(cooldownRef.current!);
          cooldownRef.current = null;
          return 0;
        }
        return s - 1;
      });
    }, 1000);
  }

  function handleOtpFailure(msg?: string) {
    const newCount = otpFailCount + 1;
    setOtpFailCount(newCount);
    setOtpCode("");
    if (newCount >= 3) {
      setError(t.otpMaxAttempts);
    } else {
      setError(msg ?? t.invalidOtpCode);
      startCooldown();
    }
  }

  async function handleVerifyAndBook(code = otpCode) {
    setError(null);
    setLoading(true);
    try {
      // The API is the only authority on whether a code is valid. No
      // client-side shortcut, and no fallback token: a code this page cannot
      // get verified is a failed attempt, not a booking. The page used to
      // accept only the literal "000000" here — rejecting every real SMS code
      // before the API saw it — and then book on a literal "mock-booking-token"
      // when the server said no. → FIX-38
      let authToken: string;
      try {
        const verifyRes = await fetch(`${API_URL}/api/v1/public/otp/verify`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ phone, code }),
        });
        const verifyJson = await verifyRes.json();
        if (!verifyRes.ok || !verifyJson.success) {
          // No argument: the wording comes from the active locale, not from the
          // API's English message. The three locales are the product.
          handleOtpFailure();
          return;
        }
        authToken = verifyJson.data.bookingToken;
      } catch {
        // A transport failure is not a wrong code, so it must not consume one
        // of the customer's three attempts or start the cooldown.
        setError(t.somethingWentWrong);
        return;
      }

      const bookRes = await fetch(`${API_URL}/api/v1/public/bookings`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessSlug,
          serviceId,
          staffId,
          startTime,
          customerName: name,
          customerPhone: phone,
          bookingToken: authToken,
        }),
      });
      const bookJson = await bookRes.json();
      if (!bookRes.ok || !bookJson.success) {
        if (bookJson.error?.code === "SLOT_CONFLICT") { setSlotTaken(true); return; }
        setError(t.bookingFailed);
        return;
      }
      setBookingToken(bookJson.data.bookingToken);
      setStep("confirmed");
    } catch {
      setError(t.somethingWentWrong);
    } finally {
      setLoading(false);
    }
  }

  // ── Deposit payment flow ────────────────────────────────────────────────────
  function handleGoToPayment(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!nameValid) { setError(t.invalidName ?? "Full name must contain only letters, max 30 characters."); return; }
    if (!phoneValid) { setError(t.invalidPhone ?? "Phone must be exactly 9 digits and start with 07."); return; }
    setStep("payment");
  }

  async function handlePayDeposit() {
    setError(null);
    setLoading(true);
    try {
      // Simulate payment processing (always succeeds — template 1)
      await new Promise((r) => setTimeout(r, 1500));

      const bookRes = await fetch(`${API_URL}/api/v1/public/bookings/deposit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessSlug,
          serviceId,
          staffId,
          startTime,
          customerName: name,
          customerPhone: phone,
        }),
      });
      const bookJson = await bookRes.json();
      if (!bookRes.ok || !bookJson.success) {
        if (bookJson.error?.code === "SLOT_CONFLICT") { setSlotTaken(true); return; }
        setError(t.bookingFailed);
        setStep("payment");
        return;
      }
      setBookingToken(bookJson.data.bookingToken);
      if (bookJson.data.depositCharged != null) setDepositCharged(Number(bookJson.data.depositCharged));
      setStep("confirmed");
    } catch {
      setError(t.somethingWentWrong);
      setStep("payment");
    } finally {
      setLoading(false);
    }
  }

  // Deposit amount display
  const depositAmount =
    serviceDeposit?.noShowDeposit &&
    serviceDeposit.depositType &&
    serviceDeposit.depositValue != null
      ? calcDepositAmount(serviceDeposit.price, serviceDeposit.depositType, serviceDeposit.depositValue)
      : null;

  const isDepositFlow = serviceDeposit?.noShowDeposit && depositAmount != null;

  // ── Concurrency conflict popup ──────────────────────────────────────────────
  // Shown when the slot was taken while this customer was finishing. Dismissing
  // returns to the slot picker so they can choose a fresh (re-fetched) time.
  if (slotTaken) {
    return (
      <>
        <Scrim />
        <Dialog label={t.slotTakenTitle ?? "Slot taken"}>
          <div
            className="mx-auto grid h-16 w-16 place-items-center rounded-full border border-[rgb(var(--ns-warn-dot)/.3)] text-warn-dot"
            style={{ background: "rgb(var(--ns-warn-dot) / .1)" }}
          >
            <svg className="h-8 w-8" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
            </svg>
          </div>
          <h2 className="text-xl font-extrabold tracking-[-0.02em] text-ink">{t.slotTakenTitle}</h2>
          <p className="text-sm text-muted">{t.slotNoLongerAvailable}</p>
          <BookButton
            className="w-full"
            onClick={() => router.push(`/book/${businessSlug}/slots/${serviceId}?staffId=${staffId}`)}
          >
            {t.chooseAnotherTime}
          </BookButton>
        </Dialog>
      </>
    );
  }

  // ── Step: Loading ───────────────────────────────────────────────────────────
  if (step === "loading") {
    return (
      <div className="flex justify-center py-12 text-accent">
        <Spinner className="h-6 w-6" />
      </div>
    );
  }

  // ── Step: Customer details ──────────────────────────────────────────────────
  if (step === "details") {
    return (
      <BookCard>
        <form onSubmit={isDepositFlow ? handleGoToPayment : handleSendOtp} className="space-y-4">
          {isDepositFlow && (
            <NoticeBox>
              {t.aDepositOf}{" "}
              <span className="font-jetbrains font-semibold">
                {depositAmount?.toLocaleString()} {t.currency}
              </span>{" "}
              {t.isRequiredToConfirm}
            </NoticeBox>
          )}

          <BookField
            label={t.yourNameLabel}
            value={name}
            onChange={(e) => {
              const v = e.target.value;
              if (v.length <= 30) setName(v);
            }}
            placeholder="Ana Petrovska"
            maxLength={30}
            required
            autoFocus
          />

          <BookField
            label={t.phoneLabel}
            type="tel"
            inputMode="numeric"
            value={phone}
            onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 9))}
            placeholder="07XXXXXXX"
            hint={isDepositFlow ? t.phoneHintDeposit : (t.phoneHintOtp ?? "9 digits, starts with 07")}
            maxLength={9}
            required
          />

          {error && <ErrorBox>{error}</ErrorBox>}

          <BookButton type="submit" loading={loading} className="w-full">
            {isDepositFlow ? t.continueToPayment : t.sendVerificationCode}
          </BookButton>
        </form>
      </BookCard>
    );
  }

  // ── Step: OTP ───────────────────────────────────────────────────────────────
  if (step === "otp") {
    const isLocked = otpFailCount >= 3;
    const isCoolingDown = otpCooldown > 0;
    const inputBlocked = isLocked || isCoolingDown || loading;

    return (
      <BookCard>
        <div className="space-y-5">
          <p className="text-sm text-muted">
            {t.enterCodeSentTo}{" "}
            <span className="font-jetbrains font-semibold text-ink">{phone}</span>
          </p>

          <CodeInput
            label={t.verificationCodeLabel}
            value={otpCode}
            onChange={(code) => {
              if (inputBlocked) return;
              setOtpCode(code);
              setError(null);
            }}
            onComplete={(code) => {
              if (!inputBlocked) handleVerifyAndBook(code);
            }}
            disabled={inputBlocked}
            error={!!error && !isLocked}
            autoFocus={!isLocked}
          />

          {isLocked ? (
            <ErrorBox>{t.otpMaxAttempts}</ErrorBox>
          ) : (
            error && (
              <ErrorBox>
                <span className="block">{error}</span>
                {isCoolingDown && (
                  <span className="mt-0.5 block font-jetbrains text-[11px] opacity-70">
                    {t.otpTryAgainIn} {otpCooldown} {t.otpSeconds}
                  </span>
                )}
              </ErrorBox>
            )
          )}

          <BookButton
            onClick={() => handleVerifyAndBook()}
            loading={loading}
            disabled={otpCode.length !== 6 || isLocked || isCoolingDown}
            className="w-full"
          >
            {isCoolingDown ? `${t.otpTryAgainIn} ${otpCooldown}s…` : t.verifyAndBook}
          </BookButton>

          {!isLocked && (
            <button
              type="button"
              onClick={() => {
                setStep("details");
                setOtpCode("");
                setError(null);
                setOtpFailCount(0);
                setOtpCooldown(0);
                if (cooldownRef.current) clearInterval(cooldownRef.current);
              }}
              className="w-full text-center text-sm font-semibold text-muted transition-colors hover:text-ink"
            >
              {t.changePhoneNumber}
            </button>
          )}
        </div>
      </BookCard>
    );
  }

  // ── Step: Payment (deposit) ─────────────────────────────────────────────────
  if (step === "payment") {
    return (
      <BookCard>
        <div className="space-y-5">
          <div>
            <h3 className="text-base font-extrabold tracking-[-0.02em] text-ink">{t.payDepositTitle}</h3>
            <p className="mt-1 text-sm text-muted">{t.payDepositDesc}</p>
          </div>

          {/* Booking summary */}
          <div className="overflow-hidden rounded-[13px] border border-line/[.08]">
            <div className="flex justify-between gap-3 px-4 py-2.5 text-sm">
              <span className="text-subtle">{t.serviceLabel}</span>
              <span className="font-semibold text-ink">{serviceDeposit?.name}</span>
            </div>
            <div className="flex justify-between gap-3 border-t border-line/[.06] px-4 py-2.5 text-sm">
              <span className="text-subtle">{t.servicePriceLabel}</span>
              <span className="font-jetbrains font-semibold text-ink">
                {serviceDeposit?.price.toLocaleString()} {t.currency}
              </span>
            </div>
            <div
              className="flex justify-between gap-3 border-t border-[rgb(var(--ns-warn-dot)/.2)] px-4 py-3 text-sm"
              style={{ background: "rgb(var(--ns-warn-dot) / .1)" }}
            >
              <span className="font-semibold text-warn">{t.depositDueNow}</span>
              <span className="font-jetbrains font-bold text-warn">
                {depositAmount?.toLocaleString()} {t.currency}
              </span>
            </div>
          </div>

          {/* Mock card form — Casys is not wired yet; these fields are read-only
              placeholders so nothing is ever collected or transmitted. */}
          <div className="space-y-3 rounded-[13px] border border-line/[.08] p-4">
            <div className="flex items-center gap-2">
              <svg className="h-4 w-4 text-ghost" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
              </svg>
              <span className="font-jetbrains text-[10.5px] font-semibold uppercase tracking-[.1em] text-subtle">
                {t.cardPaymentCasys}
              </span>
            </div>
            <input
              className="h-11 w-full rounded-[11px] border border-line/[.12] bg-field px-3 font-jetbrains text-sm text-ink-3 outline-none"
              placeholder="Card number"
              aria-label="Card number"
              maxLength={19}
              defaultValue="4242 4242 4242 4242"
              readOnly
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                className="h-11 w-full rounded-[11px] border border-line/[.12] bg-field px-3 font-jetbrains text-sm text-ink-3 outline-none"
                placeholder="MM/YY"
                aria-label="Expiry"
                defaultValue="12/28"
                readOnly
              />
              <input
                className="h-11 w-full rounded-[11px] border border-line/[.12] bg-field px-3 font-jetbrains text-sm text-ink-3 outline-none"
                placeholder="CVV"
                aria-label="CVV"
                defaultValue="123"
                readOnly
              />
            </div>
          </div>

          {error && <ErrorBox>{error}</ErrorBox>}

          <BookButton onClick={handlePayDeposit} loading={loading} className="w-full">
            {loading
              ? t.processingPayment
              : `${t.payNow} — ${depositAmount?.toLocaleString()} ${t.currency}`}
          </BookButton>

          <button
            type="button"
            onClick={() => { setStep("details"); setError(null); }}
            className="w-full text-center text-sm font-semibold text-muted transition-colors hover:text-ink"
          >
            ← {t.back}
          </button>
        </div>
      </BookCard>
    );
  }

  // ── Step: Confirmed ─────────────────────────────────────────────────────────
  return (
    <>
      <Scrim />
      <Dialog label={t.bookingConfirmedTitle ?? "Booking confirmed"}>
        <div
          className="mx-auto grid h-16 w-16 place-items-center rounded-full border border-[rgb(var(--ns-ok-dot)/.32)] text-ok"
          style={{ background: "rgb(var(--ns-ok-dot) / .12)" }}
        >
          <svg className="h-8 w-8" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
          </svg>
        </div>

        <h2 className="text-xl font-extrabold tracking-[-0.02em] text-ink">{t.bookingConfirmedTitle}</h2>
        <p className="text-sm text-muted">
          {t.bookingConfirmedOn}{" "}
          <span className="font-semibold text-ink-2">{formatLongDate(startTime, lang)}</span>{" "}
          {t.bookingConfirmedIsConfirmed}
        </p>

        {depositCharged != null && (
          <div
            className="rounded-[12px] border border-[rgb(var(--ns-ok-dot)/.28)] px-4 py-2.5 text-sm"
            style={{ background: "rgb(var(--ns-ok-dot) / .1)" }}
          >
            <span className="text-ok">✓ {t.depositCharged}: </span>
            <span className="font-jetbrains font-semibold text-ok">
              {depositCharged.toLocaleString()} {t.currency}
            </span>
          </div>
        )}

        <div className="rounded-[13px] border border-line/[.08] bg-line/[.02] p-3 text-left">
          <p className="mb-1.5 font-jetbrains text-[10.5px] font-semibold uppercase tracking-[.1em] text-subtle">
            {t.bookingCode}
          </p>
          <div className="flex items-center gap-2">
            <code className="min-w-0 flex-1 select-all break-all font-jetbrains text-sm font-semibold text-ink">
              {bookingToken}
            </code>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard
                  .writeText(bookingToken)
                  .then(() => {
                    setCodeCopied(true);
                    setTimeout(() => setCodeCopied(false), 2000);
                  })
                  .catch(() => {});
              }}
              title={t.copyPassword ?? "Copy"}
              className={`flex flex-none items-center gap-1 rounded-[10px] px-2.5 py-1.5 font-jetbrains text-[10.5px] font-bold uppercase tracking-[.08em] transition-colors ${
                codeCopied
                  ? "border border-[rgb(var(--ns-ok-dot)/.32)] text-ok"
                  : "border border-[rgb(255_74_87/.3)] text-accent hover:border-[rgb(255_74_87/.5)]"
              }`}
              style={codeCopied ? { background: "rgb(var(--ns-ok-dot) / .12)" } : { background: glow(0.08) }}
            >
              {codeCopied ? (
                <>
                  <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.4} d="M5 13l4 4L19 7" />
                  </svg>
                  {t.passwordCopied ?? "Copied!"}
                </>
              ) : (
                <>
                  <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                  </svg>
                  {t.copyPassword ?? "Copy"}
                </>
              )}
            </button>
          </div>
        </div>

        <p className="text-xs text-faint">{t.confirmationSmsSent}</p>

        <BookButton className="w-full" onClick={() => router.push("/")}>
          {t.doneBtn}
        </BookButton>
      </Dialog>
    </>
  );
}
