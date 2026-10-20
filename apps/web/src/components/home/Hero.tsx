"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { scrollToSection } from "@/components/PublicHeader";
import { glow, shade, line } from "@/lib/ns";
import { usePrefersReducedMotion, useScrollFrame } from "@/lib/useMediaQuery";
import {
  HOME_MOCK_COPY,
  MOCK_AVATARS,
  MOCK_DAY_START,
  MOCK_NOW,
  MOCK_SCHEDULE,
  formatMockHour,
  type HomeMockCopy,
} from "./home-copy";

const HOUR_PX = 80;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

// ─── Dashboard mock ───────────────────────────────────────────────────────────
function DashboardMock({ m }: { m: HomeMockCopy }) {
  const hours = [9, 10, 11, 12, 13];
  const nowTop = Math.round((MOCK_NOW - MOCK_DAY_START) * HOUR_PX);

  return (
    <>
      {/* Toolbar */}
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 border-b border-line/[.07] bg-line/[.015] px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="grid h-7 w-7 flex-none place-items-center rounded-lg bg-[linear-gradient(135deg,#E80819,#6E0410)] text-xs font-extrabold text-white">
            {m.biz[0]}
          </span>
          <span className="truncate text-sm font-bold">{m.biz}</span>
          <span className="text-[9px] text-faint">▼</span>
        </div>
        <div className="flex items-center gap-2.5">
          <span className="grid h-[26px] w-[26px] place-items-center rounded-lg border border-line/10 text-sm text-muted">‹</span>
          <span className="whitespace-nowrap text-[13px] font-bold">{m.dateLong}</span>
          <span className="grid h-[26px] w-[26px] place-items-center rounded-lg border border-line/10 text-sm text-muted">›</span>
        </div>
        <div className="flex items-center justify-end gap-2.5">
          <div className="hidden rounded-[9px] bg-line/5 p-[3px] text-xs font-semibold min-[860px]:flex">
            <span className="rounded-[7px] bg-line/10 px-2.5 py-[5px] text-ink">{m.day}</span>
            <span className="px-2.5 py-[5px] text-subtle">{m.week}</span>
          </div>
          <span className="hidden h-[30px] items-center whitespace-nowrap rounded-[9px] bg-brand px-3 text-xs font-bold text-white min-[860px]:inline-flex">
            + {m.newAppt}
          </span>
        </div>
      </div>

      {/* Staff header */}
      <div className="grid grid-cols-[56px_repeat(3,minmax(0,1fr))] border-b border-line/[.06]">
        <div />
        {MOCK_SCHEDULE.map((blocks, s) => (
          <div key={s} className="flex min-w-0 items-center gap-2.5 border-l border-line/[.06] p-3">
            <span
              className="grid h-7 w-7 flex-none place-items-center rounded-full text-xs font-extrabold text-white"
              style={{ background: MOCK_AVATARS[s] }}
            >
              {m.staff[s][0]}
            </span>
            <div className="min-w-0">
              <div className="truncate text-[13px] font-bold">{m.staff[s]}</div>
              <div className="truncate font-jetbrains text-[11px] font-medium leading-[1.3] text-subtle">
                {blocks.length} {m.appts}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Day grid */}
      <div className="relative">
        <div className="grid grid-cols-[56px_repeat(3,minmax(0,1fr))]">
          <div className="relative h-[400px]">
            {hours.map((h) => (
              <span
                key={h}
                className="absolute right-2.5 font-jetbrains text-[10.5px] font-medium leading-none text-faint"
                style={{ top: (h - MOCK_DAY_START) * HOUR_PX + 6 }}
              >
                {formatMockHour(h)}
              </span>
            ))}
          </div>
          {MOCK_SCHEDULE.map((blocks, s) => (
            <div
              key={s}
              className="relative h-[400px] border-l border-line/[.06]"
              style={{ backgroundImage: `repeating-linear-gradient(180deg, ${line(0.05)} 0 1px, transparent 1px ${HOUR_PX}px)` }}
            >
              {blocks.map(([start, dur, svc, client, kind]) => {
                const isNew = kind === "new";
                const tag = isNew ? m.isNew : kind === "deposit" ? `${m.deposit} ✓` : "";
                const timeColor = isNew ? "text-white/90" : "text-link";
                const clientColor = isNew ? "text-white" : "text-ink";
                return (
                  <div
                    key={start}
                    className="absolute inset-x-1.5 overflow-hidden rounded-[10px] border px-[9px] py-1.5"
                    style={{
                      top: (start - MOCK_DAY_START) * HOUR_PX + 2,
                      height: dur * HOUR_PX - 4,
                      background: isNew ? "linear-gradient(180deg,#F0182B,#B30414)" : glow(0.11),
                      borderColor: isNew ? "rgb(255 130 140 / .75)" : "rgb(255 74 87 / .24)",
                      boxShadow: isNew ? `0 0 0 1px rgb(255 74 87 / .45), 0 0 40px ${glow(0.75)}` : "none",
                    }}
                  >
                    {dur < 0.7 ? (
                      <div className="flex h-full items-center gap-[7px] overflow-hidden whitespace-nowrap">
                        <span className={`font-jetbrains text-[10.5px] font-semibold leading-none ${timeColor}`}>{formatMockHour(start)}</span>
                        <span className={`truncate text-[12.5px] font-bold ${clientColor}`}>{m.clients[client]}</span>
                      </div>
                    ) : (
                      <>
                        <div className={`flex items-center justify-between gap-1.5 whitespace-nowrap font-jetbrains text-[10.5px] font-semibold leading-[1.4] ${timeColor}`}>
                          <span>{formatMockHour(start)}</span>
                          <span>{tag}</span>
                        </div>
                        <div className={`mt-[3px] truncate text-[13px] font-bold ${clientColor}`}>{m.clients[client]}</div>
                        <div className={`mt-px truncate text-[11.5px] ${isNew ? "text-white/[.82]" : "text-muted"}`}>
                          {m.services[svc][0]} · {m.services[svc][1]}
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>

        {/* "Now" line */}
        <div
          className="pointer-events-none absolute left-14 right-0 border-t border-accent"
          style={{ top: nowTop, boxShadow: `0 0 14px 1px ${glow(0.65)}` }}
        >
          <span className="absolute -left-[50px] -top-[9px] rounded-[5px] bg-brand px-[5px] py-[3px] font-jetbrains text-[10px] font-semibold leading-none text-white">
            {formatMockHour(MOCK_NOW)}
          </span>
          <span className="absolute -left-1 -top-[5px] h-[9px] w-[9px] rounded-full bg-accent" />
        </div>
      </div>
    </>
  );
}

// ─── Overnight activity stream ────────────────────────────────────────────────
// A new event drops in on top every few seconds; at most three stay visible.
function ActivityStream({ m, reducedMotion }: { m: HomeMockCopy; reducedMotion: boolean }) {
  const [count, setCount] = useState(3);

  useEffect(() => {
    if (reducedMotion) return;
    const id = setInterval(() => {
      if (!document.hidden) setCount((n) => n + 1);
    }, 2800);
    return () => clearInterval(id);
  }, [reducedMotion]);

  const items = [];
  for (let k = 0; k < 4; k++) {
    const idx = count - 1 - k;
    if (idx < 0) break;
    const [time, title, detail] = m.stream[idx % m.stream.length];
    const visible = k < 3;
    const top = k === 0;
    items.push(
      <div
        key={idx}
        className={`absolute inset-x-0 top-0 flex h-[66px] items-center gap-3 rounded-[14px] border bg-surface/[.84] px-3.5 backdrop-blur-md transition-[opacity,transform,border-color,box-shadow] duration-700 ease-ns ${
          top ? "border-[rgb(255_74_87/.5)]" : "border-line/10"
        } ${top && count > 3 ? "animate-ns-in" : ""}`}
        style={{
          opacity: visible ? 1 - k * 0.22 : 0,
          transform: `translateY(${k * 78 + (visible ? 0 : 10)}px)`,
          boxShadow: top
            ? `0 0 0 1px ${glow(0.15)}, 0 18px 50px -18px ${glow(0.7)}`
            : `0 18px 40px -24px ${shade(0.8)}`,
        }}
      >
        <span className="min-w-10 font-jetbrains text-xs font-semibold leading-none text-accent-2">{time}</span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13.5px] font-bold text-ink">{title}</div>
          <div className="mt-[3px] truncate text-[12.5px] text-muted">{detail}</div>
        </div>
      </div>,
    );
  }

  return (
    <div className="relative z-[3] mt-5 w-full min-[860px]:absolute min-[860px]:-right-2.5 min-[860px]:top-[150px] min-[860px]:mt-0 min-[860px]:w-[300px] min-[1100px]:-right-11 min-[1100px]:top-[140px] min-[1100px]:w-[330px]">
      <div className="mb-3 inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-line/[.08] bg-bg/[.82] px-[11px] py-[7px] font-jetbrains text-[10.5px] font-semibold uppercase leading-none tracking-[.12em] text-ink-3 backdrop-blur-[10px]">
        <span className="h-1.5 w-1.5 rounded-sm bg-brand shadow-[0_0_10px_#E80819]" />
        {m.streamLabel}
      </div>
      <div className="relative h-[226px]">{items}</div>
    </div>
  );
}

// ─── Hero ─────────────────────────────────────────────────────────────────────
export function Hero() {
  const { t, lang } = useLanguage();
  const m = HOME_MOCK_COPY[lang];
  const reducedMotion = usePrefersReducedMotion();

  const heroRef = useRef<HTMLElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const dashRef = useRef<HTMLDivElement>(null);

  // The dashboard tilts back at the top of the page and flattens over the
  // first 55% of a viewport of scroll.
  useScrollFrame(() => {
    const hero = heroRef.current;
    const dash = dashRef.current;
    if (!hero || !dash) return;
    const p = clamp01(-hero.getBoundingClientRect().top / (window.innerHeight * 0.55));
    dash.style.transform = `perspective(2200px) rotateX(${((1 - p) * 16).toFixed(2)}deg) scale(${(0.94 + 0.06 * p).toFixed(4)})`;
  }, !reducedMotion);

  // Background grid is revealed by a spotlight that follows the cursor
  function onPointerMove(e: React.PointerEvent) {
    const grid = gridRef.current;
    const hero = heroRef.current;
    if (!grid || !hero || reducedMotion) return;
    const r = hero.getBoundingClientRect();
    const mask = `radial-gradient(460px circle at ${e.clientX - r.left}px ${e.clientY - r.top}px, #000, transparent 72%)`;
    grid.style.maskImage = mask;
    grid.style.webkitMaskImage = mask;
  }

  const restingMask = "radial-gradient(560px circle at 72% 16%, #000, transparent 72%)";
  const demoLabel = t.bookADemo ?? "Book a demo";

  return (
    <section ref={heroRef} onPointerMove={onPointerMove} className="relative overflow-clip pt-[clamp(56px,8vw,120px)]">
      <div
        ref={gridRef}
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage: `linear-gradient(${line(0.06)} 1px, transparent 1px), linear-gradient(90deg, ${line(0.06)} 1px, transparent 1px)`,
          backgroundSize: "56px 56px",
          backgroundPosition: "-1px -1px",
          maskImage: restingMask,
          WebkitMaskImage: restingMask,
        }}
      />
      <div
        className="pointer-events-none absolute left-1/2 top-[44%] h-[1000px] w-[1700px] -translate-x-1/2"
        style={{ background: `radial-gradient(closest-side, ${glow(0.4)}, ${glow(0.13)} 48%, transparent 74%)` }}
      />

      <div className="relative mx-auto max-w-[1240px] px-[clamp(18px,4vw,40px)]">
        <div className="mb-[clamp(24px,3vw,36px)] flex flex-wrap items-center gap-2.5">
          <span
            className="inline-flex h-8 items-center gap-[9px] whitespace-nowrap rounded-full border border-[rgb(255_74_87/.38)] pl-3 pr-[13px] font-jetbrains text-xs font-semibold leading-none text-danger-3"
            style={{ background: glow(0.09) }}
          >
            <span className="inline-block h-2 w-2 animate-ns-pulse rounded-full bg-accent shadow-[0_0_12px_#E80819]" />
            <span>02:14</span>
            <span className="opacity-45">/</span>
            <span>{m.newBooking}</span>
          </span>
          {(["chipReminders", "chipDeposits", "chipStaff"] as const).map((chip) => (
            <span
              key={chip}
              className="inline-flex h-8 items-center gap-2 whitespace-nowrap rounded-full border border-line/10 px-[13px] font-jetbrains text-xs font-medium leading-none text-ink-3"
            >
              <span className="h-1.5 w-1.5 rounded-sm bg-brand" />
              {t[chip]}
            </span>
          ))}
        </div>

        <h1 className="m-0 max-w-[1040px] text-balance text-[clamp(40px,7.4vw,112px)] font-extrabold leading-[.97] tracking-[-0.05em]">
          <span className="block">{t.heroTitle}</span>
          <span className="block text-accent" style={{ textShadow: `0 0 60px ${glow(0.55)}` }}>
            {t.heroAccent}
          </span>
        </h1>

        <div className="mt-[clamp(24px,3vw,40px)] flex flex-wrap items-end justify-between gap-x-14 gap-y-7">
          <p className="m-0 max-w-[560px] text-pretty text-[clamp(17px,1.45vw,20px)] leading-[1.6] text-muted">
            {t.heroSubtitle}
          </p>
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap gap-3">
              <Link
                href="/book/calendra"
                className="ns-btn-primary inline-flex h-14 items-center gap-3 whitespace-nowrap rounded-[15px] px-[26px] text-base font-bold hover:-translate-y-px"
                style={{
                  boxShadow: `inset 0 1px 0 rgb(255 255 255 / .25), 0 0 0 1px rgb(255 90 100 / .35), 0 16px 44px -14px ${glow(0.95)}`,
                }}
              >
                {demoLabel}
                <span className="text-lg">→</span>
              </Link>
              <button
                type="button"
                onClick={() => scrollToSection("how-it-works")}
                className="inline-flex h-14 items-center whitespace-nowrap rounded-[15px] border border-line/[.16] bg-line/[.03] px-[22px] text-base font-semibold text-ink transition-colors hover:bg-line/[.08]"
              >
                {t.heroCtaSecondary}
              </button>
            </div>
            <div className="flex flex-wrap gap-x-[18px] gap-y-1.5 font-jetbrains text-xs font-medium leading-[1.4] text-subtle">
              {[t.heroReassure1, t.heroReassure2].map((r) => (
                <span key={r} className="inline-flex items-center gap-2">
                  <span className="text-ok-dot">✓</span>
                  {r}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Product illustration — sample data, hidden from assistive tech */}
      <div className="relative mx-auto mt-[clamp(48px,6vw,88px)] max-w-[1240px] px-[clamp(12px,3vw,40px)]" aria-hidden="true">
        <div className="relative mx-auto max-w-[1160px]">
          <div
            ref={dashRef}
            className="origin-top overflow-hidden rounded-[20px] border border-line/[.12] bg-gradient-to-b from-surface-hi to-field will-change-transform"
            style={{
              transform: reducedMotion
                ? "perspective(2200px) rotateX(8deg) scale(.97)"
                : "perspective(2200px) rotateX(16deg) scale(.94)",
              boxShadow: `0 60px 140px -40px ${glow(0.5)}, 0 30px 60px -30px ${shade(0.9)}`,
            }}
          >
            <DashboardMock m={m} />
          </div>
          <ActivityStream m={m} reducedMotion={reducedMotion} />
        </div>
      </div>
      <div className="pointer-events-none relative z-[4] -mt-[140px] h-[140px] bg-gradient-to-b from-bg/0 to-bg" />
    </section>
  );
}
