"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { PUBLIC_HEADER_HEIGHT } from "@/components/PublicHeader";
import { glow, shade, RED_GRADIENT } from "@/lib/ns";
import { useMediaQuery, useScrollFrame } from "@/lib/useMediaQuery";
import {
  HOME_MOCK_COPY,
  MOCK_AVATARS,
  MOCK_DAY_HOURS,
  MOCK_DAY_START,
  MOCK_SCHEDULE,
  type HomeMockCopy,
} from "./home-copy";

// The six features, told as six moments of one working day.
const MOMENT_TIMES = ["02:14", "11:00", "13:20", "15:00", "19:30", "21:00"] as const;
const dayFraction = (time: string) => {
  const [h, min] = time.split(":").map(Number);
  return (h + min / 60) / 24;
};

const monoLabel = "font-jetbrains text-[11px] font-semibold uppercase leading-none tracking-[.14em] text-subtle";

// ─── Visual card shell ────────────────────────────────────────────────────────
function VisualCard({ blob, children }: { blob: React.CSSProperties & { alpha: number }; children: React.ReactNode }) {
  const { alpha, ...position } = blob;
  return (
    <div
      aria-hidden="true"
      className="relative overflow-clip rounded-3xl border border-line/10 bg-gradient-to-b from-surface-hi to-surface-lo p-[clamp(20px,2.4vw,30px)]"
      style={{ boxShadow: `0 50px 100px -50px ${shade(0.95)}` }}
    >
      <div
        className="pointer-events-none absolute rounded-full"
        style={{ ...position, background: `radial-gradient(closest-side, ${glow(alpha)}, transparent)` }}
      />
      <div className="relative">{children}</div>
    </div>
  );
}

// 02:14 — a booking arrives overnight
function NewBookingVisual({ m }: { m: HomeMockCopy }) {
  const tints = [0.3, 0.2, 0.38, 0.16, 0.46];
  const rows = [
    [m.service, `${m.services[1][0]} · ${m.services[1][1]}`],
    [m.when, `${m.days[5]} 17.10 · 11:00`],
    [m.withStaff, m.staff[0]],
  ];
  return (
    <VisualCard blob={{ width: 420, height: 420, right: -170, top: -210, alpha: 0.34 }}>
      <div className="flex items-center gap-2.5">
        <span className="h-2 w-2 rounded-full bg-accent shadow-[0_0_12px_#E80819]" />
        <span className="text-sm font-bold">{m.newBooking}</span>
        <span className="ml-auto font-jetbrains text-xs font-medium leading-none text-subtle">02:14</span>
      </div>
      <div className="mt-5 text-[clamp(26px,2.6vw,34px)] font-extrabold tracking-[-0.03em]">{m.clients[0]}</div>
      <div className="mt-4 grid gap-px overflow-hidden rounded-[14px] bg-line/[.07]">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 bg-well px-3.5 py-3 text-sm">
            <span className="text-subtle">{k}</span>
            <span className="text-right font-bold">{v}</span>
          </div>
        ))}
      </div>
      <div className="mt-4 inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-ok-dot/10 px-3 py-2 text-[13px] font-bold text-ok">
        ✓ {m.viaSms}
      </div>
      <div className="mt-[22px] grid grid-cols-7 gap-2">
        {m.days.map((d, i) => (
          <div key={d} className="flex flex-col items-center gap-[7px]">
            <div
              className="grid aspect-square w-full place-items-center rounded-[9px] text-[13px] font-extrabold text-white"
              style={
                i === 5
                  ? { background: "linear-gradient(135deg,rgb(var(--ns-accent)),#C40414)", boxShadow: `0 0 26px ${glow(0.75)}` }
                  : { background: i === 6 ? "rgb(var(--ns-line) / .04)" : `rgb(232 8 25 / ${tints[i]})` }
              }
            >
              {i === 5 ? "✓" : ""}
            </div>
            <span className={`font-jetbrains text-[10.5px] font-medium leading-none ${i === 5 ? "text-accent-2" : "text-subtle"}`}>{d}</span>
          </div>
        ))}
      </div>
    </VisualCard>
  );
}

// 11:00 — the reminder SMS goes out by itself
function ReminderVisual({ m }: { m: HomeMockCopy }) {
  return (
    <VisualCard blob={{ width: 420, height: 420, left: -180, bottom: -220, alpha: 0.3 }}>
      <div className="flex items-center gap-3">
        <span className="grid h-[42px] w-[42px] place-items-center rounded-full border border-line/[.08] bg-raised">
          <Image src="/calendra-mark.png" alt="" width={24} height={24} className="h-6 w-6" />
        </span>
        <div>
          <div className="text-[15px] font-bold">Calendra</div>
          <div className="font-jetbrains text-[11.5px] font-medium leading-[1.4] text-subtle">SMS · 11:00</div>
        </div>
      </div>
      <div className="mt-[22px] max-w-[420px] rounded-[20px_20px_20px_6px] border border-line/[.06] bg-bubble px-[18px] py-4 text-[clamp(15px,1.4vw,17px)] leading-[1.55]">
        {m.sms}
      </div>
      <div className="mt-2.5 font-jetbrains text-[11.5px] font-medium leading-none text-ok">✓✓ {m.delivered} · 11:00</div>
      <div className="mt-7 border-t border-dashed border-line/[.12] pt-5">
        <div className="flex items-center gap-3">
          <div className="flex flex-col gap-1">
            <span className="font-jetbrains text-xs font-semibold leading-none text-ink">{m.days[4]} 11:00</span>
            <span className="text-xs text-subtle">SMS</span>
          </div>
          <div className="relative h-0.5 flex-1 bg-[linear-gradient(90deg,rgb(var(--ns-accent)),rgb(255_59_74/.15))]">
            <span className="absolute -top-[11px] left-1/2 -translate-x-1/2 rounded-full border border-line/[.12] bg-surface-hi px-2 py-[3px] font-jetbrains text-[10.5px] font-semibold leading-none text-link">
              24h
            </span>
          </div>
          <div className="flex flex-col items-end gap-1">
            <span className="font-jetbrains text-xs font-semibold leading-none text-ink">{m.days[5]} 11:00</span>
            <span className="text-xs text-subtle">{m.services[1][0]}</span>
          </div>
        </div>
        <div className="mt-3.5 text-[13px] text-muted">{m.auto24}</div>
      </div>
    </VisualCard>
  );
}

// 13:20 — deposit paid, slot protected
function DepositVisual({ m }: { m: HomeMockCopy }) {
  const tierStyles: React.CSSProperties[] = [
    { background: "rgb(var(--ns-line) / .14)" },
    { background: "rgb(255 74 87 / .55)" },
    { background: "#E80819", boxShadow: `0 0 14px ${glow(0.7)}` },
  ];
  return (
    <VisualCard blob={{ width: 440, height: 440, right: -160, bottom: -240, alpha: 0.32 }}>
      <div className="flex items-center justify-between">
        <span className={monoLabel}>{m.deposit}</span>
        <span className="rounded-[7px] border border-line/[.12] px-[9px] py-1.5 font-jetbrains text-[11px] font-semibold leading-none text-ink-2">Casys</span>
      </div>
      <div className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-2.5">
        <span className="text-[clamp(40px,4.4vw,56px)] font-extrabold leading-none tracking-[-0.045em]">
          {m.depositAmount} {m.currency}
        </span>
        <span className="inline-flex items-center gap-[7px] rounded-full bg-ok-dot/10 px-[11px] py-[7px] text-[13px] font-bold text-ok">
          ✓ {m.paidVia}
        </span>
      </div>
      <div className="mt-2.5 text-sm text-muted">
        {m.clients[1]} · {m.services[1][0]} · {m.days[5]} 12:00
      </div>
      <div className={`mt-7 ${monoLabel}`}>{m.policyTitle}</div>
      <div className="mt-3 grid grid-cols-[1.6fr_1fr_1fr] gap-1.5">
        {m.policy.map(([k, v], i) => (
          <div key={k}>
            <div className="h-2.5 rounded-full" style={tierStyles[i]} />
            <div className="mt-2.5 font-jetbrains text-xs font-semibold leading-[1.2]">{k}</div>
            <div className="mt-1 text-[12.5px] text-muted">{v}</div>
          </div>
        ))}
      </div>
      <div
        className="mt-[22px] flex items-center gap-2.5 rounded-[14px] border border-[rgb(255_74_87/.25)] px-3.5 py-3 text-sm font-bold text-danger-3"
        style={{ background: glow(0.08) }}
      >
        <span className="h-2 w-2 rounded-sm bg-brand" />
        {m.protectedSlot}
      </div>
    </VisualCard>
  );
}

// 15:00 — each team member sees their own day
function TeamVisual({ m }: { m: HomeMockCopy }) {
  return (
    <VisualCard blob={{ width: 420, height: 420, right: -170, top: -210, alpha: 0.3 }}>
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-bold">{m.dateLong}</span>
        <span className="font-jetbrains text-[11px] font-medium leading-none text-subtle">09:00 — 14:00</span>
      </div>
      <div className="mt-[22px] flex flex-col gap-4">
        {MOCK_SCHEDULE.map((blocks, s) => (
          <div key={s} className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3.5">
            <span
              className="grid h-10 w-10 place-items-center rounded-full text-sm font-extrabold text-white"
              style={{ background: MOCK_AVATARS[s] }}
            >
              {m.staff[s][0]}
            </span>
            <div>
              <div className="flex justify-between gap-2.5 text-sm">
                <span className="font-bold">{m.staff[s]}</span>
                <span className="font-jetbrains text-[11.5px] font-medium leading-[1.5] text-subtle">
                  {blocks.length} {m.appts}
                </span>
              </div>
              <div className="relative mt-2 h-4 rounded-md bg-line/5">
                {blocks.map(([start, dur, , , kind]) => (
                  <span
                    key={start}
                    className="absolute inset-y-0 rounded-[5px]"
                    style={{
                      left: `${(((start - MOCK_DAY_START) / MOCK_DAY_HOURS) * 100).toFixed(1)}%`,
                      width: `${((dur / MOCK_DAY_HOURS) * 100).toFixed(1)}%`,
                      background: kind === "new" ? "rgb(var(--ns-accent))" : "rgb(255 74 87 / .42)",
                      boxShadow: kind === "new" ? `0 0 12px ${glow(0.9)}` : "none",
                    }}
                  />
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-6 flex items-center gap-2.5 rounded-[14px] bg-line/[.04] px-3.5 py-3 text-sm font-semibold text-ink-2">
        <span className="h-2 w-2 rounded-sm bg-brand" />
        {m.onlyOwn}
      </div>
    </VisualCard>
  );
}

// 19:30 — the booking page in a different language from the one being read
function MultilingualVisual({ lang }: { lang: "mk" | "en" | "sq" }) {
  const other = lang === "sq" ? "mk" : "sq";
  const o = HOME_MOCK_COPY[other];
  return (
    <VisualCard blob={{ width: 420, height: 420, left: -170, top: -210, alpha: 0.28 }}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="grid h-[30px] w-[30px] flex-none place-items-center rounded-[9px] bg-[linear-gradient(135deg,#E80819,#6E0410)] text-[13px] font-extrabold text-white">
            {o.biz[0]}
          </span>
          <span className="whitespace-nowrap text-[15px] font-bold">{o.biz}</span>
        </div>
        <div className="flex gap-0.5 rounded-full border border-line/[.12] p-[3px]">
          {(["mk", "en", "sq"] as const).map((c) => (
            <span
              key={c}
              className={`rounded-full px-[9px] py-[5px] font-jetbrains text-[11px] font-semibold leading-none ${
                c === other ? "bg-brand text-white" : "text-subtle"
              }`}
            >
              {c.toUpperCase()}
            </span>
          ))}
        </div>
      </div>
      <div className="mt-[22px] text-[21px] font-extrabold tracking-[-0.02em]">{o.pickService}</div>
      <div className="mt-3.5 flex flex-col gap-2">
        {o.services.slice(0, 3).map(([name, duration, price], i) => (
          <div
            key={name}
            className={`flex items-center gap-3 rounded-[14px] border px-3.5 py-[13px] ${
              i === 0 ? "border-[rgb(255_74_87/.6)]" : "border-line/[.08] bg-line/[.015]"
            }`}
            style={i === 0 ? { background: glow(0.09) } : undefined}
          >
            <span className={`grid h-[18px] w-[18px] flex-none place-items-center rounded-full border-2 ${i === 0 ? "border-accent-2" : "border-line/25"}`}>
              <span className={`h-2 w-2 rounded-full ${i === 0 ? "bg-accent-2" : ""}`} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-[14.5px] font-bold">{name}</div>
              <div className="font-jetbrains text-[11.5px] font-medium leading-[1.5] text-subtle">{duration}</div>
            </div>
            <span className="whitespace-nowrap text-sm font-bold">{price}</span>
          </div>
        ))}
      </div>
      <div className="mt-4 grid h-12 place-items-center rounded-[13px] text-[15px] font-bold text-white" style={{ background: RED_GRADIENT }}>
        {o.book}
      </div>
    </VisualCard>
  );
}

// 21:00 — day closed, money in the account
function DayClosedVisual({ m }: { m: HomeMockCopy }) {
  const stats = [
    { value: "14", label: m.appts, color: "text-ink" },
    { value: "0", label: m.noShows, color: "text-ok" },
    { value: m.dayTotal, label: `${m.currency} · ${m.deposits}`, color: "text-accent-2" },
  ];
  return (
    <VisualCard blob={{ width: 460, height: 460, right: -180, bottom: -250, alpha: 0.34 }}>
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-bold">{m.dateLong}</span>
        <span className="font-jetbrains text-xs font-medium leading-none text-subtle">21:00</span>
      </div>
      <div className="mt-5 grid grid-cols-3 gap-2.5">
        {stats.map((s) => (
          <div key={s.label} className="min-w-0 rounded-2xl border border-line/[.07] bg-line/[.035] px-3.5 py-4">
            <div className={`whitespace-nowrap text-[clamp(22px,2.4vw,32px)] font-extrabold tracking-[-0.035em] ${s.color}`}>{s.value}</div>
            <div className="mt-1 text-[12.5px] text-muted">{s.label}</div>
          </div>
        ))}
      </div>
      <div className="mt-4 grid grid-cols-7 gap-1.5">
        {Array.from({ length: 14 }, (_, i) => (
          <span
            key={i}
            className="block aspect-square rounded-lg"
            style={{
              background: i < 7 ? `rgb(232 8 25 / ${(0.95 - i * 0.05).toFixed(2)})` : `rgb(255 74 87 / ${(0.5 - (i - 7) * 0.04).toFixed(2)})`,
              boxShadow: i === 0 ? `0 0 18px ${glow(0.7)}` : "none",
            }}
          />
        ))}
      </div>
      <div
        className="mt-[18px] flex items-center gap-3 rounded-2xl border border-[rgb(255_74_87/.3)] px-4 py-3.5"
        style={{ background: `linear-gradient(90deg, ${glow(0.18)}, ${glow(0.04)})` }}
      >
        <span className="text-lg text-accent-2">→</span>
        <span className="text-[14.5px] font-bold">{m.toAccount}</span>
        <span className="ml-auto whitespace-nowrap font-jetbrains text-sm font-semibold leading-none text-ink">
          {m.dayTotal} {m.currency}
        </span>
      </div>
    </VisualCard>
  );
}

// ─── Section ──────────────────────────────────────────────────────────────────
export function DaySection() {
  const { t, lang } = useLanguage();
  const m = HOME_MOCK_COPY[lang];
  const [active, setActive] = useState(0);
  const trackRef = useRef<HTMLDivElement>(null);

  // Scroll-driven "stage" on wide screens; a plain stacked list on mobile or
  // when the visitor prefers reduced motion.
  const stage = useMediaQuery("(min-width: 860px) and (prefers-reduced-motion: no-preference)");

  useScrollFrame(() => {
    const track = trackRef.current;
    if (!track) return;
    const viewport = window.innerHeight - PUBLIC_HEADER_HEIGHT;
    const span = Math.max(1, track.offsetHeight - viewport);
    const progress = Math.min(1, Math.max(0, (PUBLIC_HEADER_HEIGHT - track.getBoundingClientRect().top) / span));
    setActive(Math.min(5, Math.floor(progress * 6)));
  }, stage);

  function jumpTo(i: number) {
    const track = trackRef.current;
    if (!track) return;
    const top = track.getBoundingClientRect().top + window.scrollY - PUBLIC_HEADER_HEIGHT;
    const span = track.offsetHeight - (window.innerHeight - PUBLIC_HEADER_HEIGHT);
    window.scrollTo({ top: top + (span * (i + 0.5)) / 6, behavior: "smooth" });
  }

  const visuals = [
    <NewBookingVisual key="v1" m={m} />,
    <ReminderVisual key="v2" m={m} />,
    <DepositVisual key="v3" m={m} />,
    <TeamVisual key="v4" m={m} />,
    <MultilingualVisual key="v5" lang={lang} />,
    <DayClosedVisual key="v6" m={m} />,
  ];

  return (
    <section id="features" className="relative pt-[clamp(80px,10vw,140px)]">
      <div className="mx-auto max-w-[1240px] px-[clamp(18px,4vw,40px)]">
        <div className="ns-eyebrow">{t.dayEyebrow}</div>
        <h2 className="mb-0 mt-[18px] max-w-[900px] text-balance text-[clamp(34px,4.8vw,68px)] font-extrabold leading-[1.02] tracking-[-0.04em]">
          {t.featuresTitle}
        </h2>
        <p className="mb-0 mt-[18px] max-w-[560px] text-lg leading-[1.6] text-muted">{t.featuresSubtitle}</p>

        <div ref={trackRef} className="relative mt-[clamp(32px,4vw,56px)]" style={{ height: stage ? "440vh" : "auto" }}>
          <div
            className={stage ? "sticky flex flex-col justify-center" : "relative"}
            style={stage ? { top: PUBLIC_HEADER_HEIGHT, height: `calc(100vh - ${PUBLIC_HEADER_HEIGHT}px)` } : undefined}
          >
            {/* Day rail */}
            {stage && (
              <div className="mb-11 flex items-center gap-3.5">
                <span className="font-jetbrains text-[11px] font-medium leading-none text-ghost">00:00</span>
                <div className="relative h-0.5 flex-1 rounded-sm bg-line/[.08]">
                  <div
                    className="absolute inset-y-0 left-0 rounded-sm bg-[linear-gradient(90deg,#4A0309,rgb(var(--ns-accent)))] transition-[width] duration-[600ms] ease-ns"
                    style={{ width: `${(dayFraction(MOMENT_TIMES[active]) * 100).toFixed(2)}%`, boxShadow: `0 0 12px ${glow(0.8)}` }}
                  />
                  {MOMENT_TIMES.map((time, i) => {
                    const on = active === i;
                    const left = `${(dayFraction(time) * 100).toFixed(2)}%`;
                    return (
                      <span key={time}>
                        <button
                          type="button"
                          onClick={() => jumpTo(i)}
                          aria-label={time}
                          aria-current={on ? "step" : undefined}
                          className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full transition-all duration-[350ms] ${
                            on ? "h-3.5 w-3.5 bg-accent" : i < active ? "h-[9px] w-[9px] bg-[#B30414]" : "h-[9px] w-[9px] bg-line/25"
                          }`}
                          style={{ left, boxShadow: on ? `0 0 0 5px ${glow(0.18)}, 0 0 18px ${glow(0.9)}` : "none" }}
                        />
                        <span
                          className={`pointer-events-none absolute top-4 -translate-x-1/2 font-jetbrains text-[11px] font-semibold leading-none transition-colors duration-[350ms] ${
                            on ? "text-link" : "text-faint"
                          }`}
                          style={{ left }}
                        >
                          {time}
                        </span>
                      </span>
                    );
                  })}
                </div>
                <span className="font-jetbrains text-[11px] font-medium leading-none text-ghost">24:00</span>
              </div>
            )}

            <div className="relative" style={{ height: stage ? "clamp(480px, calc(100vh - 230px), 600px)" : "auto" }}>
              {MOMENT_TIMES.map((time, i) => {
                const on = !stage || active === i;
                const n = i + 1;
                return (
                  <div
                    key={time}
                    aria-hidden={!on}
                    className={`grid items-center gap-7 min-[860px]:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)] min-[860px]:gap-[clamp(32px,5vw,88px)] ${
                      stage ? "absolute inset-0" : "relative border-t border-line/[.08] py-[clamp(44px,5vw,72px)]"
                    }`}
                    style={{
                      opacity: on ? 1 : 0,
                      transform: on ? "none" : `translateY(${i < active ? -36 : 36}px)`,
                      pointerEvents: on ? "auto" : "none",
                      transition: "opacity .6s ease, transform .8s cubic-bezier(.2,.8,.2,1)",
                    }}
                  >
                    <div>
                      <div
                        className="font-jetbrains text-[clamp(60px,8.4vw,124px)] font-medium leading-[.9] tracking-[-0.07em] text-accent"
                        style={{ textShadow: `0 0 50px ${glow(0.55)}` }}
                      >
                        {time}
                      </div>
                      <div className="mt-[26px] flex items-center gap-2.5 font-jetbrains text-[11.5px] font-semibold uppercase leading-none tracking-[.14em] text-accent-2">
                        <span className="h-1.5 w-1.5 rounded-sm bg-brand" />
                        {t[`feature${n}Title`]}
                      </div>
                      <h3 className="mb-0 mt-3.5 max-w-[540px] text-balance text-[clamp(26px,2.9vw,42px)] font-extrabold leading-[1.08] tracking-[-0.035em]">
                        {t[`dayMoment${n}`]}
                      </h3>
                      <p className="mb-0 mt-4 max-w-[460px] text-pretty text-[17px] leading-[1.6] text-muted">{t[`feature${n}Desc`]}</p>
                    </div>
                    {visuals[i]}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
