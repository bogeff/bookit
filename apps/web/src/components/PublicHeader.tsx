"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useLanguage } from "@/contexts/LanguageContext";
import { useLoginModal } from "@/contexts/LoginModalContext";
import { ThemeToggle } from "@/components/ThemeToggle";

/** Height of the sticky header — in-page scroll targets are offset by this. */
export const PUBLIC_HEADER_HEIGHT = 68;

export function scrollToSection(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  window.scrollTo({
    top: el.getBoundingClientRect().top + window.scrollY - PUBLIC_HEADER_HEIGHT,
    behavior: reduceMotion ? "auto" : "smooth",
  });
}

const DEMO_HREF = "/book/calendra";

export function PublicHeader({ showPricing = true }: { showPricing?: boolean }) {
  const { t, lang, setLang } = useLanguage();
  const { open: openLogin } = useLoginModal();
  const pathname = usePathname();
  const onHome = pathname === "/";
  const [menuOpen, setMenuOpen] = useState(false);

  // The menu only exists below 1100px — close it if the viewport grows past that
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1100px)");
    const onChange = () => { if (mq.matches) setMenuOpen(false); };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const sections = [
    { label: t.navFeatures, id: "features" },
    { label: t.navHowItWorks, id: "how-it-works" },
    ...(showPricing ? [{ label: t.navPricing ?? "Pricing", id: "pricing" }] : []),
  ];

  // On the homepage section links scroll in place; elsewhere they navigate to it
  function onSectionClick(e: React.MouseEvent, id: string) {
    setMenuOpen(false);
    if (!onHome) return;
    e.preventDefault();
    scrollToSection(id);
  }

  function onLogoClick(e: React.MouseEvent) {
    if (!onHome) return;
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const demoLabel = t.bookADemo ?? "Book a demo";

  return (
    <header className="ns-root sticky top-0 z-50 border-b border-line/[.07] bg-bg/[.74] text-ink backdrop-blur-lg backdrop-saturate-150">
      <div className="mx-auto flex h-[68px] max-w-[1240px] items-center gap-[clamp(16px,2.4vw,32px)] px-[clamp(18px,4vw,40px)]">
        <Link href="/" onClick={onLogoClick} className="flex items-center gap-2.5">
          <Image src="/calendra-mark.png" alt="Calendra" width={30} height={30} priority className="h-[30px] w-[30px]" />
          <span className="text-lg font-extrabold tracking-[-0.03em] text-ink">Calendra</span>
        </Link>

        <nav className="ml-2 hidden items-center gap-[clamp(16px,2vw,28px)] whitespace-nowrap min-[1100px]:flex">
          {sections.map((s) => (
            <Link
              key={s.id}
              href={`/#${s.id}`}
              onClick={(e) => onSectionClick(e, s.id)}
              className="text-sm font-semibold text-muted transition-colors hover:text-ink"
            >
              {s.label}
            </Link>
          ))}
          <Link href="/contact" className="text-sm font-semibold text-muted transition-colors hover:text-ink">
            {t.navContact}
          </Link>
        </nav>

        <div className="ml-auto flex items-center gap-[clamp(10px,1.4vw,18px)]">
          <ThemeToggle variant="pill" className="max-[859px]:hidden" />
          <ThemeToggle variant="icon" className="min-[860px]:hidden" />

          <div role="group" aria-label="Language" className="flex gap-0.5 rounded-full border border-line/[.12] bg-line/[.02] p-[3px]">
            {(["mk", "en", "sq"] as const).map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => setLang(l)}
                aria-pressed={lang === l}
                className={`rounded-full px-[9px] py-1.5 font-jetbrains text-[11px] font-semibold leading-none tracking-[.06em] transition-colors ${
                  lang === l ? "bg-brand text-white" : "text-subtle hover:text-ink"
                }`}
              >
                {l.toUpperCase()}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => openLogin()}
            className="hidden whitespace-nowrap text-sm font-semibold text-ink transition-colors hover:text-accent-2 min-[1100px]:block"
          >
            {t.signIn}
          </button>

          <Link
            href={DEMO_HREF}
            className="ns-btn-primary hidden h-10 items-center whitespace-nowrap rounded-[11px] px-4 text-sm font-bold min-[860px]:inline-flex"
          >
            {demoLabel}
          </Link>

          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            aria-label={t.navMenu ?? "Menu"}
            aria-expanded={menuOpen}
            className="flex h-10 w-10 flex-col items-center justify-center gap-[5px] rounded-[11px] border border-line/[.14] min-[1100px]:hidden"
          >
            <span className="h-0.5 w-4 rounded-sm bg-ink" />
            <span className="h-0.5 w-4 rounded-sm bg-ink" />
          </button>
        </div>
      </div>

      {menuOpen && (
        <div className="flex flex-col border-t border-line/[.07] px-[clamp(18px,4vw,40px)] pb-5 pt-1.5 min-[1100px]:hidden">
          {sections.map((s) => (
            <Link
              key={s.id}
              href={`/#${s.id}`}
              onClick={(e) => onSectionClick(e, s.id)}
              className="border-b border-line/[.07] py-[15px] text-[17px] font-bold"
            >
              {s.label}
            </Link>
          ))}
          <Link
            href="/contact"
            onClick={() => setMenuOpen(false)}
            className="border-b border-line/[.07] py-[15px] text-[17px] font-bold"
          >
            {t.navContact}
          </Link>
          <div className="mt-[18px] flex gap-2.5">
            <button
              type="button"
              onClick={() => { setMenuOpen(false); openLogin(); }}
              className="grid h-12 flex-1 place-items-center rounded-[13px] border border-line/[.16] text-[15px] font-bold"
            >
              {t.signIn}
            </button>
            <Link
              href={DEMO_HREF}
              onClick={() => setMenuOpen(false)}
              className="ns-btn-primary grid h-12 flex-1 place-items-center rounded-[13px] text-[15px] font-bold"
            >
              {demoLabel}
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
