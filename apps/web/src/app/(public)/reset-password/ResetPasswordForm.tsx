"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Button, Input } from "@bookit/ui";
import { useLanguage } from "@/contexts/LanguageContext";

const MIN_LENGTH = 8;

// Where the reset email's link lands. The token lives in the query string and
// is the only credential — there is no session here. → FIX-16
export function ResetPasswordForm() {
  const router = useRouter();
  const { t } = useLanguage();
  const token = useSearchParams().get("token") ?? "";

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  // A dead link is a different story from a wrong password: it needs a new
  // email, not another attempt, so it replaces the form rather than sitting
  // above it.
  const [linkDead, setLinkDead] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (password.length < MIN_LENGTH) {
      setError(t.passwordTooShort);
      return;
    }
    if (password !== confirm) {
      setError(t.passwordsDoNotMatch);
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, newPassword: password }),
      });
      const json = await res.json();

      if (!res.ok || !json.success) {
        const code = json.error?.code;
        if (
          code === "RESET_TOKEN_EXPIRED" ||
          code === "RESET_TOKEN_USED" ||
          code === "RESET_TOKEN_INVALID"
        ) {
          setLinkDead(true);
          return;
        }
        setError(json.error?.message ?? t.somethingWentWrong);
        return;
      }

      setDone(true);
    } catch {
      setError(t.somethingWentWrong);
    } finally {
      setLoading(false);
    }
  }

  if (!token || linkDead) {
    return (
      <Shell title={t.resetLinkInvalidTitle} description={t.resetLinkInvalidDesc} tone="warn">
        <div className="flex flex-col gap-3">
          <Button onClick={() => router.push("/?forgot=1")}>{t.requestNewResetLink}</Button>
          <Link href="/" className="text-center text-sm text-gray-500 underline underline-offset-4 hover:text-gray-900">
            {t.goToLogin}
          </Link>
        </div>
      </Shell>
    );
  }

  if (done) {
    return (
      <Shell title={t.passwordUpdatedTitle} description={t.passwordUpdatedDesc} tone="ok">
        <Button onClick={() => router.push("/?login=1")}>{t.goToLogin}</Button>
      </Shell>
    );
  }

  return (
    <Shell title={t.setNewPasswordTitle} description={t.setNewPasswordDesc}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="relative">
          <Input
            label={t.newPassword}
            type={showPassword ? "text" : "password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={t.enterNewPassword}
            autoComplete="new-password"
            autoFocus
            required
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            className="absolute right-3 top-[34px] text-xs font-medium text-gray-500 hover:text-gray-900"
          >
            {showPassword ? "–" : "👁"}
          </button>
        </div>

        <Input
          label={t.confirmNewPassword}
          type={showPassword ? "text" : "password"}
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          placeholder={t.confirmNewPassword}
          autoComplete="new-password"
          required
        />

        {error && (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}

        <Button type="submit" loading={loading} disabled={loading}>
          {t.setNewPasswordAction}
        </Button>
      </form>
    </Shell>
  );
}

function Shell({
  title,
  description,
  tone,
  children,
}: {
  title: string;
  description: string;
  tone?: "ok" | "warn";
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-8 shadow-sm">
        <div className="mb-6 text-center">
          {tone && (
            <div
              className={`mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full ${
                tone === "ok" ? "bg-green-50 text-green-600" : "bg-amber-50 text-amber-600"
              }`}
            >
              <svg className="h-7 w-7" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.5}
                  d={
                    tone === "ok"
                      ? "M9 12.75 11.25 15 15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"
                      : "M12 9v3.75m9-.75a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 3.75h.008v.008H12v-.008Z"
                  }
                />
              </svg>
            </div>
          )}
          <h1 className="text-lg font-bold text-gray-900">{title}</h1>
          <p className="mt-1 text-sm text-gray-500">{description}</p>
        </div>
        {children}
      </div>
    </div>
  );
}
