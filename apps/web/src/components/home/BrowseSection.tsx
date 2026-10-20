"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { glow } from "@/lib/ns";
import { usePrefersReducedMotion } from "@/lib/useMediaQuery";
import { HOME_MOCK_COPY } from "./home-copy";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

interface BusinessCard {
  id: string;
  slug: string;
  name: string;
  city: string | null;
  address: string | null;
  logoUrl: string | null;
}

const CATEGORIES = [
  "categoryBarber",
  "categoryHairSalon",
  "categoryBeauty",
  "categorySpa",
  "categoryMassage",
  "categoryDental",
  "categoryClinic",
  "categoryGym",
] as const;

const AVATARS = [
  "linear-gradient(135deg,#E80819,#6E0410)",
  "linear-gradient(135deg,#C2414C,#4A0E14)",
  "linear-gradient(135deg,#8A1520,#2A0A0D)",
];

/**
 * Types example searches into the input's placeholder, one after another.
 * Stands down (plain placeholder) while the field is focused or has a value,
 * and for visitors who prefer reduced motion.
 */
function useTypedPlaceholder(
  inputRef: React.RefObject<HTMLInputElement>,
  examples: string[],
  fallback: string,
  idle: boolean,
) {
  const reducedMotion = usePrefersReducedMotion();
  // Read through refs so the timer loop survives re-renders without restarting
  const state = useRef({ examples, fallback, idle });
  state.current = { examples, fallback, idle };

  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    if (reducedMotion) {
      input.placeholder = state.current.fallback;
      return;
    }

    let example = 0;
    let chars = 0;
    let typing = true;
    let timer: ReturnType<typeof setTimeout>;

    const step = () => {
      const { examples: list, fallback: plain, idle: canType } = state.current;
      if (!canType || document.activeElement === input || list.length === 0) {
        input.placeholder = plain;
        timer = setTimeout(step, 500);
        return;
      }
      const text = list[example % list.length];
      if (typing) {
        chars = Math.min(chars + 1, text.length);
        if (chars === text.length) {
          input.placeholder = text;
          typing = false;
          timer = setTimeout(step, 1800);
          return;
        }
      } else {
        chars = Math.max(chars - 1, 0);
        if (chars === 0) {
          typing = true;
          example++;
        }
      }
      input.placeholder = `${text.slice(0, chars)}|`;
      timer = setTimeout(step, typing ? 75 : 28);
    };

    step();
    return () => clearTimeout(timer);
  }, [inputRef, reducedMotion]);
}

export function BrowseSection({ maxItems = 20 }: { maxItems?: number }) {
  const { t, lang } = useLanguage();
  const [query, setQuery] = useState("");
  const [businesses, setBusinesses] = useState<BusinessCard[]>([]);
  const [loading, setLoading] = useState(true);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useTypedPlaceholder(inputRef, HOME_MOCK_COPY[lang].searchExamples, t.searchPlaceholder, query === "");

  async function fetchBusinesses(q: string) {
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: String(maxItems) });
      if (q) params.set("q", q);
      const res = await fetch(`${API_URL}/api/v1/public/businesses/search?${params}`);
      const json = await res.json();
      if (json.success) setBusinesses(json.data);
    } catch {
      setBusinesses([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchBusinesses(query);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [maxItems]);

  function handleInput(val: string) {
    setQuery(val);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => fetchBusinesses(val), 400);
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (debounceRef.current) clearTimeout(debounceRef.current);
    inputRef.current?.blur();
    fetchBusinesses(query);
  }

  const chips = [
    { key: "all", label: t.browseAll ?? "All", value: "" },
    ...CATEGORIES.map((cat) => ({ key: cat, label: t[cat], value: t[cat] ?? cat })),
  ];

  return (
    <section id="browse" className="relative overflow-clip border-t border-line/[.08] py-[clamp(80px,10vw,140px)]">
      <div
        className="pointer-events-none absolute -left-[300px] -top-[200px] h-[1000px] w-[1000px] rounded-full"
        style={{ background: `radial-gradient(closest-side, ${glow(0.16)}, transparent)` }}
      />
      <div className="relative mx-auto max-w-[1240px] px-[clamp(18px,4vw,40px)]">
        <div className="ns-eyebrow">{t.browseEyebrow}</div>
        <h2 className="mb-0 mt-[18px] max-w-[820px] text-balance text-[clamp(34px,4.8vw,68px)] font-extrabold leading-[1.02] tracking-[-0.04em]">
          {t.browseTitle}
        </h2>
        <p className="mb-0 mt-[18px] max-w-[600px] text-lg leading-[1.6] text-muted">{t.browseSubtitle}</p>

        {/* Search bar */}
        <form
          onSubmit={onSubmit}
          className="mt-9 flex max-w-[820px] items-center gap-3 rounded-[20px] border border-line/[.14] bg-surface py-2 pl-5 pr-2"
          style={{ boxShadow: `0 0 0 6px ${glow(0.05)}, 0 30px 90px -40px ${glow(0.7)}` }}
        >
          <svg className="h-[18px] w-[18px] flex-none text-accent-2" fill="none" viewBox="0 0 24 24" strokeWidth={2.4} stroke="currentColor" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
          </svg>
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => handleInput(e.target.value)}
            aria-label={t.searchPlaceholder}
            placeholder={t.searchPlaceholder}
            className="h-[52px] min-w-0 flex-1 border-0 bg-transparent text-[17px] font-medium text-ink outline-none"
          />
          <button type="submit" className="ns-btn-primary h-[52px] rounded-[14px] px-[22px] text-[15px] font-bold [box-shadow:inset_0_1px_0_rgb(255_255_255/.22)]">
            {t.searchButton}
          </button>
        </form>

        {/* Category chips */}
        <div className="mt-[18px] flex flex-wrap gap-2">
          {chips.map((chip) => {
            const on = query === chip.value;
            return (
              <button
                key={chip.key}
                type="button"
                onClick={() => handleInput(chip.value)}
                aria-pressed={on}
                className={`h-9 rounded-full border px-[15px] text-[13.5px] font-semibold transition-colors ${
                  on ? "border-brand bg-brand text-white" : "border-line/[.12] bg-line/[.03] text-ink-2 hover:border-line/30"
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>

        {/* Results */}
        {loading ? (
          <p className="mb-0 mt-8 py-10 text-sm text-subtle">{t.loading}</p>
        ) : businesses.length === 0 ? (
          <div className="mt-8 rounded-[20px] border border-dashed border-line/[.16] p-7 text-[15px] text-muted">
            <p className="m-0 font-bold text-ink">{t.noResultsTitle}</p>
            <p className="mb-0 mt-1">{t.noResultsDesc}</p>
            <Link href="/register" className="mt-4 inline-block text-sm font-semibold text-link transition-colors hover:text-accent-2">
              {t.heroCtaPrimary} →
            </Link>
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-[repeat(auto-fill,minmax(min(100%,330px),1fr))] gap-3.5">
            {businesses.map((b, i) => (
              <Link
                key={b.id}
                href={`/book/${b.slug}`}
                className="group flex items-center gap-3 rounded-[20px] border border-line/[.09] bg-surface p-5 transition-colors hover:border-[rgb(255_74_87/.45)]"
              >
                <span
                  className="grid h-[46px] w-[46px] flex-none place-items-center overflow-hidden rounded-[13px] text-[17px] font-extrabold text-white"
                  style={{ background: AVATARS[i % AVATARS.length] }}
                >
                  {b.logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={b.logoUrl} alt="" className="h-full w-full object-cover" />
                  ) : (
                    b.name.charAt(0).toUpperCase()
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-base font-extrabold tracking-[-0.01em] text-ink">{b.name}</span>
                  {(b.city || b.address) && (
                    <span className="mt-0.5 block truncate text-[13px] text-muted">{b.city ?? b.address}</span>
                  )}
                </span>
                <span className="grid h-[34px] flex-none place-items-center whitespace-nowrap rounded-[10px] border border-line/[.14] px-3 font-jetbrains text-[12.5px] font-semibold text-ink-2 transition-colors group-hover:border-brand group-hover:bg-brand group-hover:text-white">
                  {t.browseBook ?? "Book"} →
                </span>
              </Link>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
