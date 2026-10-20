"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@bookit/ui";
import { useLanguage } from "@/contexts/LanguageContext";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

// Where the reminder SMS's cancel link lands. The booking token is the whole
// credential — same pattern as the confirmation SMS. → FEAT-02
export function CancelBooking({ token }: { token: string }) {
  const { t } = useLanguage();
  const [state, setState] = useState<"idle" | "working" | "done" | "failed">("idle");
  const [penalty, setPenalty] = useState(0);
  const [error, setError] = useState<string | null>(null);

  async function cancel() {
    setState("working");
    setError(null);
    try {
      const res = await fetch(`${API_URL}/api/v1/public/bookings/${encodeURIComponent(token)}`, {
        method: "DELETE",
      });
      const json = await res.json();

      if (!res.ok || !json.success) {
        setError(json.error?.message ?? t.somethingWentWrong);
        setState("failed");
        return;
      }

      setPenalty(Number(json.data?.penaltyAmount ?? 0));
      setState("done");
    } catch {
      setError(t.somethingWentWrong);
      setState("failed");
    }
  }

  if (state === "done") {
    return (
      <Shell tone="ok" title={t.bookingCancelledTitle}>
        <p className="text-sm text-gray-500">
          {penalty > 0
            ? (t.bookingCancelledWithPenalty ?? '').replace("{amount}", penalty.toLocaleString())
            : t.bookingCancelledFree}
        </p>
        <Link
          href="/"
          className="mt-6 inline-block text-sm text-gray-500 underline underline-offset-4 hover:text-gray-900"
        >
          {t.browseOtherBusinesses}
        </Link>
      </Shell>
    );
  }

  if (state === "failed") {
    return (
      <Shell tone="warn" title={t.cancelFailedTitle}>
        <p className="text-sm text-gray-500">{error}</p>
        <Link
          href="/"
          className="mt-6 inline-block text-sm text-gray-500 underline underline-offset-4 hover:text-gray-900"
        >
          {t.browseOtherBusinesses}
        </Link>
      </Shell>
    );
  }

  return (
    <Shell title={t.cancelBookingTitle}>
      {/* The exact penalty depends on how close the appointment is, and that
          is the API's call — the page states the rule rather than guessing a
          number. → ADR-0003 */}
      <p className="mb-6 text-sm text-gray-500">{t.cancelBookingDesc}</p>
      <div className="flex flex-col gap-3">
        <Button variant="danger" onClick={cancel} loading={state === "working"} disabled={state === "working"}>
          {t.confirmCancelBooking}
        </Button>
        <Link
          href="/"
          className="text-center text-sm text-gray-500 underline underline-offset-4 hover:text-gray-900"
        >
          {t.keepBooking}
        </Link>
      </div>
    </Shell>
  );
}

function Shell({
  title,
  tone,
  children,
}: {
  title: string;
  tone?: "ok" | "warn";
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-8 text-center shadow-sm">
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
        <h1 className="mb-1 text-lg font-bold text-gray-900">{title}</h1>
        {children}
      </div>
    </div>
  );
}
