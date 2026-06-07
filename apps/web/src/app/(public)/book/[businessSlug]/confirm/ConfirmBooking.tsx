"use client";
import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { Button, Input } from "@bookit/ui";
import { useLanguage } from "@/contexts/LanguageContext";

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
    if (newCount >= 3) {
      setError(t.otpMaxAttempts);
    } else {
      setError(msg ?? t.invalidOtpCode);
      startCooldown();
    }
  }

  async function handleVerifyAndBook() {
    // Client-side validation: only 000000 is accepted
    if (otpCode !== "000000") {
      handleOtpFailure();
      return;
    }

    setError(null);
    setLoading(true);
    try {
      // Attempt server verify; fall back gracefully if backend hasn't yet sent a real OTP
      let authToken = "mock-booking-token";
      try {
        const verifyRes = await fetch(`${API_URL}/api/v1/public/otp/verify`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ phone, code: otpCode }),
        });
        const verifyJson = await verifyRes.json();
        if (verifyRes.ok && verifyJson.success) {
          authToken = verifyJson.data.bookingToken;
        }
      } catch { /* use fallback token */ }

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
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-40" />
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            role="alertdialog"
            aria-modal="true"
            className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-8 text-center space-y-4 animate-in fade-in zoom-in-95 duration-200"
          >
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-amber-100">
              <svg className="h-9 w-9 text-amber-500" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
              </svg>
            </div>
            <h2 className="text-xl font-bold text-gray-900">{t.slotTakenTitle}</h2>
            <p className="text-sm text-gray-600">{t.slotNoLongerAvailable}</p>
            <button
              onClick={() =>
                router.push(`/book/${businessSlug}/slots/${serviceId}?staffId=${staffId}`)
              }
              className="block w-full rounded-xl bg-[#E80819] py-3 text-sm font-semibold text-white hover:bg-[#cc0614] transition-colors"
            >
              {t.chooseAnotherTime}
            </button>
          </div>
        </div>
      </>
    );
  }

  // ── Step: Loading ───────────────────────────────────────────────────────────
  if (step === "loading") {
    return (
      <div className="flex justify-center py-12">
        <svg className="w-6 h-6 animate-spin text-[#E80819]" fill="none" viewBox="0 0 24 24">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
        </svg>
      </div>
    );
  }

  // ── Step: Customer details ──────────────────────────────────────────────────
  if (step === "details") {
    return (
      <form
        onSubmit={isDepositFlow ? handleGoToPayment : handleSendOtp}
        className="rounded-xl border bg-white p-6 space-y-4"
      >
        {isDepositFlow && (
          <div className="rounded-lg bg-amber-50 border border-amber-200 px-4 py-3 flex items-start gap-3">
            <svg className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <p className="text-sm text-amber-800">
              {t.aDepositOf}{" "}
              <span className="font-semibold">{depositAmount?.toLocaleString()} {t.currency}</span>{" "}
              {t.isRequiredToConfirm}
            </p>
          </div>
        )}
        <Input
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
        <Input
          label={t.phoneLabel}
          type="tel"
          inputMode="numeric"
          value={phone}
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, '').slice(0, 9);
            setPhone(v);
          }}
          placeholder="07XXXXXXX"
          hint={isDepositFlow ? t.phoneHintDeposit : (t.phoneHintOtp ?? "9 digits, starts with 07")}
          maxLength={9}
          required
        />
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}
        <Button type="submit" loading={loading} className="w-full">
          {isDepositFlow ? t.continueToPayment : t.sendVerificationCode}
        </Button>
      </form>
    );
  }

  // ── Step: OTP ───────────────────────────────────────────────────────────────
  if (step === "otp") {
    const isLocked = otpFailCount >= 3;
    const isCoolingDown = otpCooldown > 0;

    return (
      <div className="rounded-xl border bg-white p-6 space-y-4">
        <p className="text-sm text-gray-600">
          {t.enterCodeSentTo} <span className="font-medium">{phone}</span>
        </p>
        <Input
          label={t.verificationCodeLabel}
          value={otpCode}
          onChange={(e) => {
            if (!isLocked && !isCoolingDown) {
              setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6));
            }
          }}
          placeholder="123456"
          maxLength={6}
          autoFocus={!isLocked}
          disabled={isLocked || isCoolingDown}
        />

        {/* Error / cooldown / lockout messages */}
        {isLocked ? (
          <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2.5 text-sm text-red-700">
            {t.otpMaxAttempts}
          </div>
        ) : error && (
          <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2.5 space-y-1">
            <p className="text-sm text-red-600">{error}</p>
            {isCoolingDown && (
              <p className="text-xs text-red-400">
                {t.otpTryAgainIn} {otpCooldown} {t.otpSeconds}
              </p>
            )}
          </div>
        )}

        <Button
          onClick={handleVerifyAndBook}
          loading={loading}
          disabled={otpCode.length !== 6 || isLocked || isCoolingDown}
          className="w-full"
        >
          {isCoolingDown
            ? `${t.otpTryAgainIn} ${otpCooldown}s…`
            : t.verifyAndBook}
        </Button>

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
            className="w-full text-center text-sm text-gray-500 hover:text-gray-700"
          >
            {t.changePhoneNumber}
          </button>
        )}
      </div>
    );
  }

  // ── Step: Payment (deposit) ─────────────────────────────────────────────────
  if (step === "payment") {
    return (
      <div className="rounded-xl border bg-white p-6 space-y-5">
        <div>
          <h3 className="text-base font-semibold text-gray-900">{t.payDepositTitle}</h3>
          <p className="mt-1 text-sm text-gray-500">{t.payDepositDesc}</p>
        </div>

        {/* Booking summary */}
        <div className="rounded-lg bg-gray-50 divide-y divide-gray-100 text-sm">
          <div className="flex justify-between px-4 py-2.5">
            <span className="text-gray-500">{t.serviceLabel}</span>
            <span className="font-medium text-gray-900">{serviceDeposit?.name}</span>
          </div>
          <div className="flex justify-between px-4 py-2.5">
            <span className="text-gray-500">{t.servicePriceLabel}</span>
            <span className="font-medium text-gray-900">{serviceDeposit?.price.toLocaleString()} {t.currency}</span>
          </div>
          <div className="flex justify-between px-4 py-2.5 bg-amber-50 rounded-b-lg">
            <span className="font-semibold text-amber-800">{t.depositDueNow}</span>
            <span className="font-bold text-amber-900">{depositAmount?.toLocaleString()} {t.currency}</span>
          </div>
        </div>

        {/* Mock card form */}
        <div className="rounded-lg border border-gray-200 p-4 space-y-3">
          <div className="flex items-center gap-2 mb-1">
            <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
            </svg>
            <span className="text-xs font-medium text-gray-500 uppercase tracking-wide">{t.cardPaymentCasys}</span>
          </div>
          <input
            className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#E80819]"
            placeholder="Card number"
            maxLength={19}
            defaultValue="4242 4242 4242 4242"
            readOnly
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              className="rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#E80819]"
              placeholder="MM/YY"
              defaultValue="12/28"
              readOnly
            />
            <input
              className="rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#E80819]"
              placeholder="CVV"
              defaultValue="123"
              readOnly
            />
          </div>
        </div>

        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}

        <Button onClick={handlePayDeposit} loading={loading} className="w-full">
          {loading ? t.processingPayment : `${t.payNow} — ${depositAmount?.toLocaleString()} ${t.currency}`}
        </Button>
        <button
          type="button"
          onClick={() => { setStep("details"); setError(null); }}
          className="w-full text-center text-sm text-gray-500 hover:text-gray-700"
        >
          ← {t.back}
        </button>
      </div>
    );
  }

  // ── Step: Confirmed ─────────────────────────────────────────────────────────
  return (
    <>
      {/* Backdrop */}
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-40" />

      {/* Modal */}
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-8 text-center space-y-4 animate-in fade-in zoom-in-95 duration-200">
          {/* Checkmark */}
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-green-100">
            <svg className="h-9 w-9 text-green-600" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
            </svg>
          </div>

          <h2 className="text-xl font-bold text-gray-900">{t.bookingConfirmedTitle}</h2>
          <p className="text-sm text-gray-600">
            {t.bookingConfirmedOn}{" "}
            <span className="font-medium">
              {(() => {
                const d = new Date(startTime);
                if (lang === 'mk') {
                  const MK_DAYS = ['Недела', 'Понеделник', 'Вторник', 'Среда', 'Четврток', 'Петок', 'Сабота'];
                  const MK_MONTHS = ['Јануари', 'Февруари', 'Март', 'Април', 'Мај', 'Јуни', 'Јули', 'Август', 'Септември', 'Октомври', 'Ноември', 'Декември'];
                  return `${MK_DAYS[d.getDay()]}, ${d.getDate()} ${MK_MONTHS[d.getMonth()]}`;
                }
                if (lang === 'sq') {
                  const SQ_DAYS = ['E diel', 'E hënë', 'E martë', 'E mërkurë', 'E enjte', 'E premte', 'E shtunë'];
                  const SQ_MONTHS = ['Janar', 'Shkurt', 'Mars', 'Prill', 'Maj', 'Qershor', 'Korrik', 'Gusht', 'Shtator', 'Tetor', 'Nëntor', 'Dhjetor'];
                  return `${SQ_DAYS[d.getDay()]}, ${d.getDate()} ${SQ_MONTHS[d.getMonth()]}`;
                }
                const weekday = d.toLocaleDateString('en-US', { weekday: 'long' });
                const dayMonth = d.toLocaleDateString('en-US', { day: 'numeric', month: 'long' });
                return `${weekday}, ${dayMonth}`;
              })()}
            </span>{" "}
            {t.bookingConfirmedIsConfirmed}
          </p>

          {depositCharged != null && (
            <div className="rounded-lg bg-green-50 border border-green-200 px-4 py-2.5 text-sm">
              <span className="text-green-700">✓ {t.depositCharged}: </span>
              <span className="font-semibold text-green-800">{depositCharged.toLocaleString()} {t.currency}</span>
            </div>
          )}

          <div className="rounded-lg bg-gray-50 p-3">
            <p className="text-xs text-gray-500 mb-1">{t.bookingCode}</p>
            <div className="flex items-center gap-2">
              <code className="flex-1 font-mono text-sm font-medium text-gray-900 break-all select-all">{bookingToken}</code>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(bookingToken).then(() => {
                    setCodeCopied(true);
                    setTimeout(() => setCodeCopied(false), 2000);
                  }).catch(() => {});
                }}
                title={t.copyPassword ?? 'Copy'}
                className={`shrink-0 flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition-all duration-150 ${
                  codeCopied
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-red-100 text-[#E80819] hover:bg-red-200'
                }`}
              >
                {codeCopied ? (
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
          </div>

          <p className="text-xs text-gray-400">{t.confirmationSmsSent}</p>

          <button
            onClick={() => router.push("/")}
            className="block w-full rounded-xl bg-[#E80819] py-3 text-sm font-semibold text-white hover:bg-[#cc0614] transition-colors"
          >
            {t.doneBtn}
          </button>
        </div>
      </div>
    </>
  );
}
