"use client";

import { useRef } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { glow } from "@/lib/ns";
import { usePrefersReducedMotion, useScrollFrame } from "@/lib/useMediaQuery";

const STEPS = [
  { n: "01", titleKey: "step1Title", descKey: "step1Desc" },
  { n: "02", titleKey: "step2Title", descKey: "step2Desc" },
  { n: "03", titleKey: "step3Title", descKey: "step3Desc" },
] as const;

export function HowItWorks() {
  const { t } = useLanguage();
  const reducedMotion = usePrefersReducedMotion();
  const lineRef = useRef<HTMLDivElement>(null);

  // The rule above the steps fills left-to-right as the section scrolls in
  useScrollFrame(() => {
    const fill = lineRef.current;
    const track = fill?.parentElement;
    if (!fill || !track) return;
    const vh = window.innerHeight;
    const p = Math.min(1, Math.max(0, (vh * 0.85 - track.getBoundingClientRect().top) / (vh * 0.55)));
    fill.style.transform = `scaleX(${p.toFixed(3)})`;
  }, !reducedMotion);

  return (
    <section
      id="how-it-works"
      className="relative mt-[clamp(40px,6vw,80px)] border-t border-line/[.08] py-[clamp(80px,10vw,140px)]"
    >
      <div className="mx-auto max-w-[1240px] px-[clamp(18px,4vw,40px)]">
        <div className="ns-eyebrow">{t.navHowItWorks}</div>
        <h2 className="mb-0 mt-[18px] max-w-[820px] text-balance text-[clamp(34px,4.8vw,68px)] font-extrabold leading-[1.02] tracking-[-0.04em]">
          {t.howItWorksTitle}
        </h2>
        <p className="mb-0 mt-[18px] max-w-[560px] text-lg leading-[1.6] text-muted">{t.howItWorksSubtitle}</p>

        <div className="relative mt-[clamp(56px,7vw,96px)]">
          <div className="absolute inset-x-0 top-0 hidden h-px bg-line/10 min-[860px]:block">
            <div
              ref={lineRef}
              className="absolute inset-0 origin-left bg-[linear-gradient(90deg,#5A0309,rgb(var(--ns-accent))_70%,#FF8A92)]"
              style={{ transform: reducedMotion ? "scaleX(1)" : "scaleX(0)", boxShadow: `0 0 14px ${glow(0.8)}` }}
            />
          </div>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,280px),1fr))] gap-[clamp(36px,3vw,48px)]">
            {STEPS.map((step) => (
              <div key={step.n} className="relative pt-10">
                <span
                  className="absolute -top-1.5 left-0 h-[13px] w-[13px] rounded-full border-2 border-accent bg-bg"
                  style={{ boxShadow: `0 0 14px ${glow(0.8)}` }}
                />
                <div
                  aria-hidden="true"
                  className="text-[clamp(64px,7vw,108px)] font-extrabold leading-[.9] tracking-[-0.06em] text-transparent"
                  style={{ WebkitTextStroke: "1.5px rgb(255 74 87 / .9)", textShadow: `0 0 40px ${glow(0.35)}` }}
                >
                  {step.n}
                </div>
                <h3 className="mb-0 mt-6 max-w-[360px] text-balance text-[clamp(21px,1.9vw,26px)] font-extrabold leading-[1.2] tracking-[-0.025em]">
                  {t[step.titleKey]}
                </h3>
                <p className="mb-0 mt-3 max-w-[360px] text-pretty text-base leading-[1.6] text-muted">{t[step.descKey]}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
