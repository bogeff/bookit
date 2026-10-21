"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/contexts/LanguageContext";
import { glow, line } from "@/lib/ns";

const COUNTDOWN_SECONDS = 5;
const RING_RADIUS = 28;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export function BusinessNotFound() {
  const { t } = useLanguage();
  const router = useRouter();
  const [seconds, setSeconds] = useState(COUNTDOWN_SECONDS);

  useEffect(() => {
    if (seconds <= 0) {
      router.push("/");
      return;
    }
    const timer = setTimeout(() => setSeconds((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds, router]);

  const mask = "radial-gradient(560px circle at 50% 10%, #000, transparent 72%)";

  return (
    <div className="ns-root relative flex min-h-screen flex-col items-center justify-center overflow-clip bg-bg px-6 text-center text-ink">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage: `linear-gradient(${line(0.06)} 1px, transparent 1px), linear-gradient(90deg, ${line(
            0.06,
          )} 1px, transparent 1px)`,
          backgroundSize: "56px 56px",
          maskImage: mask,
          WebkitMaskImage: mask,
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-[-240px] h-[760px] w-[1200px] -translate-x-1/2"
        style={{ background: `radial-gradient(closest-side, ${glow(0.26)}, ${glow(0.08)} 48%, transparent 74%)` }}
      />

      <div className="relative flex flex-col items-center">
        <div
          className="mb-7 grid h-24 w-24 place-items-center rounded-full border border-[rgb(255_74_87/.26)] text-accent"
          style={{ background: glow(0.08) }}
        >
          <svg className="h-11 w-11" fill="none" viewBox="0 0 24 24" strokeWidth={1.4} stroke="currentColor">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M13.5 21v-7.5a.75.75 0 01.75-.75h3a.75.75 0 01.75.75V21m-4.5 0H2.36m11.14 0H18m0 0h3.64m-1.39 0V9.349m-16.5 11.65V9.35m0 0a3.001 3.001 0 003.75-.615A2.993 2.993 0 009.75 9.75c.896 0 1.7-.393 2.25-1.016a2.993 2.993 0 002.25 1.016c.896 0 1.7-.393 2.25-1.015a3.001 3.001 0 003.75.614m-16.5 0a3.004 3.004 0 01-.621-4.72L4.318 3.44A1.5 1.5 0 015.378 3h13.243a1.5 1.5 0 011.06.44l1.19 1.189a3 3 0 01-.621 4.72m-13.5 8.65h3.75a.75.75 0 00.75-.75V13.5a.75.75 0 00-.75-.75H6.75a.75.75 0 00-.75.75v3.75c0 .415.336.75.75.75z"
            />
          </svg>
        </div>

        <h1 className="text-[clamp(24px,5vw,34px)] font-extrabold tracking-[-0.035em] text-ink">
          {t.businessNotFoundTitle}
        </h1>
        <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted">{t.businessNotFoundDesc}</p>

        <div className="mt-9 flex flex-col items-center gap-3">
          <div className="relative grid h-16 w-16 place-items-center">
            <svg className="absolute inset-0 -rotate-90" viewBox="0 0 64 64" aria-hidden="true">
              <circle cx="32" cy="32" r={RING_RADIUS} fill="none" stroke={line(0.12)} strokeWidth="4" />
              <circle
                cx="32"
                cy="32"
                r={RING_RADIUS}
                fill="none"
                stroke="#E80819"
                strokeWidth="4"
                strokeDasharray={RING_CIRCUMFERENCE}
                strokeDashoffset={RING_CIRCUMFERENCE * (1 - seconds / COUNTDOWN_SECONDS)}
                strokeLinecap="round"
                style={{ transition: "stroke-dashoffset .8s linear" }}
              />
            </svg>
            <span className="font-jetbrains text-xl font-semibold text-accent">{seconds}</span>
          </div>
          <p className="font-jetbrains text-[11px] uppercase tracking-[.1em] text-faint">
            {t.redirectingIn} {seconds}s
          </p>
        </div>

        <button
          type="button"
          onClick={() => router.push("/")}
          className="ns-btn-primary mt-7 inline-flex h-12 items-center rounded-[13px] px-6 text-sm font-bold"
        >
          {t.goHomeNow}
        </button>
      </div>
    </div>
  );
}
