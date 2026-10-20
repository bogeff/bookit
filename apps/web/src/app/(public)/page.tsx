"use client";

import { useState, useEffect } from "react";
import { PublicHeader } from "@/components/PublicHeader";
import { PublicFooter } from "@/components/PublicFooter";
import { Hero } from "@/components/home/Hero";
import { DaySection } from "@/components/home/DaySection";
import { HowItWorks } from "@/components/home/HowItWorks";
import { CtaBand } from "@/components/home/CtaBand";
import { PricingSection } from "@/components/home/PricingSection";
import { BrowseSection } from "@/components/home/BrowseSection";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

// ─── Homepage Config Hook ────────────────────────────────────────────────────
interface HomepageConfig {
  showPricing: boolean;
  showSearchAndBusinesses: boolean;
  maxBusinessesShown: number;
}

function useHomepageConfig() {
  const [config, setConfig] = useState<HomepageConfig>({
    showPricing: true,
    showSearchAndBusinesses: true,
    maxBusinessesShown: 20,
  });

  useEffect(() => {
    fetch(`${API_URL}/api/v1/public/homepage-config`)
      .then((r) => r.json())
      .then((json) => {
        if (json.success && json.data) setConfig(json.data);
      })
      .catch(() => {});
  }, []);

  return config;
}

// ─── Page ─────────────────────────────────────────────────────────────────────
export default function HomePage() {
  const hpConfig = useHomepageConfig();

  return (
    // overflow-x-clip (not hidden) keeps the wide background glows from adding
    // a horizontal scrollbar without breaking the sticky header and stage.
    <div className="ns-root flex min-h-screen flex-col overflow-x-clip bg-bg text-ink">
      <PublicHeader showPricing={hpConfig.showPricing} />

      <main className="flex-1">
        <Hero />
        <DaySection />
        <HowItWorks />
        <CtaBand />
        {hpConfig.showPricing && <PricingSection />}
        {hpConfig.showSearchAndBusinesses && <BrowseSection maxItems={hpConfig.maxBusinessesShown} />}
      </main>

      <PublicFooter showPricing={hpConfig.showPricing} />
    </div>
  );
}
