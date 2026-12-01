"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { glow, RED_GRADIENT } from "@/lib/ns";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

interface PricingPlan {
  id: string;
  name: string;
  monthlyPrice: number;
  discount: number;
  annualDiscount: number;
  trialDays: number;
  features: string[];
  isPopular: boolean;
}

// The cursor-following spotlight on each card reads these two custom properties
function trackPointer(e: React.MouseEvent<HTMLDivElement>) {
  const el = e.currentTarget;
  const r = el.getBoundingClientRect();
  el.style.setProperty("--mx", `${e.clientX - r.left}px`);
  el.style.setProperty("--my", `${e.clientY - r.top}px`);
}

export function PricingSection() {
  const { t, lang } = useLanguage();
  const [plans, setPlans] = useState<PricingPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [billing, setBilling] = useState<"monthly" | "annual">("monthly");

  useEffect(() => {
    fetch(`${API_URL}/api/v1/public/subscription-models`)
      .then((r) => r.json())
      .then((json) => {
        if (json.success && Array.isArray(json.data)) setPlans(json.data);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (!loading && plans.length === 0) return null;

  const isAnnual = billing === "annual";
  const maxAnnualDiscount = plans.length > 0 ? Math.max(...plans.map((p) => p.annualDiscount)) : 0;
  const hasAnnualOption = maxAnnualDiscount > 0;
  const anyTrial = plans.some((p) => p.trialDays > 0);

  const money = (n: number) => n.toLocaleString(lang === "en" ? "en-US" : "de-DE");
  const currency = t.currencyShort ?? "MKD";

  return (
    <section id="pricing" className="border-t border-line/[.08] py-[clamp(80px,10vw,140px)]">
      <div className="mx-auto max-w-[1240px] px-[clamp(18px,4vw,40px)]">
        <div className="flex flex-col items-center text-center">
          <div className="ns-eyebrow">{t.navPricing ?? "Pricing"}</div>
          <h2 className="mb-0 mt-[18px] max-w-[860px] text-balance text-[clamp(32px,4.4vw,60px)] font-extrabold leading-[1.04] tracking-[-0.04em]">
            {t.pricingTitle ?? "Transparent pricing affordable for any kind of business and needs"}
          </h2>
          <p className="mb-0 mt-4 text-lg text-muted">{t.pricingSubtitle ?? "Choose the plan that fits your business"}</p>

          {/* Billing toggle — only shown when at least one plan has an annual discount */}
          {hasAnnualOption && (
            <div className="mt-8 inline-flex items-center gap-0.5 rounded-full border border-line/[.12] bg-line/[.02] p-[3px]">
              <button
                type="button"
                onClick={() => setBilling("monthly")}
                aria-pressed={!isAnnual}
                className={`rounded-full px-4 py-2 text-[13px] font-semibold transition-colors ${
                  !isAnnual ? "bg-brand text-white" : "text-subtle hover:text-ink"
                }`}
              >
                {t.monthlyLabel ?? "Monthly"}
              </button>
              <button
                type="button"
                onClick={() => setBilling("annual")}
                aria-pressed={isAnnual}
                className={`flex items-center gap-2 rounded-full px-4 py-2 text-[13px] font-semibold transition-colors ${
                  isAnnual ? "bg-brand text-white" : "text-subtle hover:text-ink"
                }`}
              >
                {t.annualLabel ?? "Annual"}
                <span className={`whitespace-nowrap font-jetbrains text-[10.5px] font-semibold ${isAnnual ? "text-white/90" : "text-ok"}`}>
                  {t.saveUpTo ?? "Save up to"} {maxAnnualDiscount}%
                </span>
              </button>
            </div>
          )}
        </div>

        {loading ? (
          <div className="flex justify-center py-16">
            <div className="h-7 w-7 animate-spin rounded-full border-2 border-brand border-t-transparent" />
          </div>
        ) : (
          <div className="mt-[clamp(40px,5vw,64px)] flex flex-col items-center gap-4 md:flex-row md:items-stretch md:justify-center md:gap-3 lg:gap-4">
            {plans.map((plan) => {
              const popular = plan.isPopular;
              const basePrice = plan.discount > 0
                ? Math.round(plan.monthlyPrice * (1 - plan.discount / 100))
                : plan.monthlyPrice;
              const planAnnualRate = plan.annualDiscount / 100;
              const displayPrice = isAnnual && plan.annualDiscount > 0
                ? Math.round(basePrice * (1 - planAnnualRate))
                : basePrice;
              const annualTotal = Math.round(basePrice * (1 - planAnnualRate) * 12);

              return (
                <div
                  key={plan.id}
                  onMouseMove={trackPointer}
                  className={`relative flex w-full max-w-[372px] flex-col rounded-3xl border p-[clamp(22px,2.2vw,30px)] md:min-w-0 md:flex-1 md:p-[18px] lg:p-[clamp(22px,2.2vw,30px)] ${
                    popular
                      ? "border-[rgb(255_74_87/.55)] [--card:linear-gradient(180deg,#FFF3F4,#FFFFFF)] dark:[--card:linear-gradient(180deg,#1F1416,#130F10)]"
                      : "border-line/[.09] [--card:rgb(var(--ns-surface))]"
                  }`}
                  style={{
                    background: `radial-gradient(380px circle at var(--mx,50%) var(--my,-10%), ${glow(popular ? 0.24 : 0.13)}, transparent 52%), var(--card)`,
                    boxShadow: popular ? `0 0 0 1px ${glow(0.22)}, 0 30px 80px -30px ${glow(0.6)}` : "none",
                  }}
                >
                  <div className="flex min-h-7 items-center justify-between gap-2.5">
                    <h3 className="m-0 text-lg font-extrabold tracking-[-0.02em]">{plan.name}</h3>
                    {popular && (
                      <span
                        className="rounded-full bg-brand px-2.5 py-1.5 font-jetbrains text-[10.5px] font-semibold uppercase leading-none tracking-[.08em] text-white"
                        style={{ boxShadow: `0 0 20px ${glow(0.6)}` }}
                      >
                        {t.popularBadge ?? "Most popular"}
                      </span>
                    )}
                  </div>

                  {anyTrial && (
                    <div className="mt-1.5 min-h-5 text-sm leading-[1.45] text-muted">
                      {plan.trialDays > 0 ? `${plan.trialDays} ${t.trialDaysLabel ?? "day free trial"}` : ""}
                    </div>
                  )}

                  {/* Price — not shown for free plans; the row keeps its height
                      so the buttons line up across cards */}
                  <div className="mt-5 flex min-h-[58px] flex-wrap items-baseline gap-x-2.5 gap-y-1.5">
                    {basePrice > 0 && (
                      <>
                        <span className="text-[clamp(40px,3.6vw,52px)] font-extrabold leading-none tracking-[-0.045em] md:text-[32px] lg:text-[clamp(40px,3.6vw,52px)]">
                          {money(displayPrice)}
                        </span>
                        <span className="text-sm text-muted">
                          {currency} {t.pricePerMonth ?? "/ month"}
                        </span>
                      </>
                    )}
                  </div>

                  {/* Annual total (paid plans with an annual discount) or the monthly discount */}
                  {isAnnual && basePrice > 0 && plan.annualDiscount > 0 ? (
                    <p className="mb-0 mt-2 text-xs text-subtle">
                      {money(annualTotal)} {currency} {t.ifPaidAnnually ?? "if paid annually"}
                    </p>
                  ) : !isAnnual && plan.discount > 0 && basePrice > 0 ? (
                    <div className="mt-2 flex items-center gap-2">
                      <span className="rounded-full bg-ok-dot/10 px-2 py-0.5 font-jetbrains text-xs font-semibold text-ok">
                        -{plan.discount}%
                      </span>
                      <span className="text-sm text-subtle line-through">
                        {money(plan.monthlyPrice)} {currency}
                      </span>
                    </div>
                  ) : null}

                  <Link
                    href="/book/calendra"
                    className={`mt-[22px] grid h-12 place-items-center rounded-[13px] border text-[15px] font-bold transition-[filter] hover:brightness-[1.2] ${
                      popular ? "border-[rgb(255_90_100/.5)] text-white" : "border-line/[.14] bg-line/[.04] text-ink"
                    }`}
                    style={popular ? { background: RED_GRADIENT } : undefined}
                  >
                    {t.bookADemo ?? "Book a demo"}
                  </Link>

                  <ul className="m-0 mt-[26px] flex list-none flex-col gap-3 border-t border-line/[.08] p-0 pt-[22px]">
                    {plan.features.map((f) => (
                      <li key={f} className="flex gap-3 text-[14.5px] leading-[1.45] text-ink-2">
                        <span
                          className="mt-1.5 h-2 w-2 flex-none rounded-sm bg-brand"
                          style={{ boxShadow: `0 0 8px ${glow(0.7)}` }}
                        />
                        {f}
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        )}

        {/* Custom plan CTA */}
        {!loading && plans.length > 0 && (
          <p className="mb-0 mt-10 text-center text-sm text-subtle">
            {t.customPlanCta ?? "You need a custom plan? Call us on +389 78 419 914"}
          </p>
        )}
      </div>
    </section>
  );
}
