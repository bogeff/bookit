"use client";
import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@bookit/ui";
import { Input } from "@bookit/ui";
import { ApiError } from "@/lib/api";
import { useLanguage } from "@/contexts/LanguageContext";

const ROLE_HOME: Record<string, string> = {
  internalAdmin: "/internal/dashboard",
  internalManager: "/internal/dashboard",
  clientAdmin: "/client/dashboard",
  clientManager: "/client/schedule",
  user: "/user/bookings",
};

export function LoginForm() {
  const router = useRouter();
  const { t } = useLanguage();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // 2FA state
  const [needs2FA, setNeeds2FA] = useState(false);
  const [twoFACode, setTwoFACode] = useState(['', '', '', '', '', '']);
  const [twoFAToken, setTwoFAToken] = useState('');
  const [trustDevice, setTrustDevice] = useState(false);
  const [trustDays, setTrustDays] = useState(14);
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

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
        setError(json.error?.message ?? t.invalidEmailOrPassword);
        return;
      }

      if (json.data.requires2FA) {
        setTwoFAToken(json.data.tempToken ?? '');
        setTrustDays(json.data.trustedDeviceDays ?? 14);
        setNeeds2FA(true);
        return;
      }

      const role = json.data.user.role as string;
      router.push(ROLE_HOME[role] ?? "/");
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
        inputRefs.current[0]?.focus();
        return;
      }

      const role = json.data.user.role as string;
      router.push(ROLE_HOME[role] ?? "/");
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
      inputRefs.current[index + 1]?.focus();
    }

    // Auto-submit when all 6 digits entered
    if (digit && index === 5) {
      const fullCode = newCode.join('');
      if (fullCode.length === 6) {
        verify2FA(fullCode);
      }
    } else if (newCode.every((d) => d !== '')) {
      verify2FA(newCode.join(''));
    }
  }

  function handleCodeKeyDown(index: number, e: React.KeyboardEvent) {
    if (e.key === 'Backspace' && !twoFACode[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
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

  // 2FA code entry screen
  if (needs2FA) {
    return (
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
              ref={(el) => { inputRefs.current[i] = el; }}
              type="text"
              inputMode="numeric"
              maxLength={1}
              value={digit}
              onChange={(e) => handleCodeChange(i, e.target.value)}
              onKeyDown={(e) => handleCodeKeyDown(i, e)}
              autoFocus={i === 0}
              className="w-12 h-12 text-center text-xl font-bold rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-[#E80819] focus:border-transparent"
            />
          ))}
        </div>

        <label className="flex items-center justify-center gap-2 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={trustDevice}
            onChange={(e) => setTrustDevice(e.target.checked)}
            className="w-4 h-4 rounded border-gray-300 text-[#E80819] focus:ring-[#E80819]"
          />
          <span className="text-sm text-gray-600">
            {(t.trustDeviceForDays ?? 'Trust this device for {days} days').replace('{days}', String(trustDays))}
          </span>
        </label>

        {error && (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
            {error}
          </p>
        )}

        <button
          onClick={() => { setNeeds2FA(false); setTwoFACode(['', '', '', '', '', '']); setError(null); setTrustDevice(false); }}
          className="text-sm text-gray-500 hover:text-gray-700 transition-colors"
        >
          {t.backToLogin ?? 'Back to login'}
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <Input
        label={t.email}
        type="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="you@example.com"
        required
        autoFocus
      />
      <div>
        <div className="flex items-center justify-between mb-1">
          <label className="block text-sm font-medium text-gray-700">
            {t.password}
          </label>
          <Link
            href="/forgot-password"
            className="text-sm text-blue-600 hover:text-blue-700 font-medium"
          >
            {t.forgotPassword}
          </Link>
        </div>
        <Input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="••••••••"
          required
        />
      </div>
      {error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
          {error}
        </p>
      )}
      <Button type="submit" loading={loading} className="w-full">
        {t.signIn}
      </Button>
    </form>
  );
}
