"use client";

import Link from "next/link";
import Image from "next/image";
import { useLanguage } from "@/contexts/LanguageContext";
import { glow } from "@/lib/ns";

export function CtaBand() {
  const { t } = useLanguage();

  return (
    <section className="relative overflow-clip border-t border-line/[.08] py-[clamp(96px,12vw,180px)] text-center">
      <div
        className="pointer-events-none absolute left-1/2 top-full h-[1000px] w-[1500px] -translate-x-1/2 -translate-y-[52%]"
        style={{ background: `radial-gradient(closest-side, ${glow(0.52)}, ${glow(0.14)} 50%, transparent 76%)` }}
      />
      <div className="relative mx-auto flex max-w-[1000px] flex-col items-center px-[clamp(18px,4vw,40px)]">
        <Image
          src="/calendra-mark.png"
          alt=""
          width={60}
          height={60}
          className="h-[60px] w-[60px]"
          style={{ filter: `drop-shadow(0 0 26px ${glow(0.75)})` }}
        />
        <h2 className="mb-0 mt-[30px] text-balance text-[clamp(36px,5.6vw,82px)] font-extrabold leading-none tracking-[-0.045em]">
          {t.ctaBandTitle}
        </h2>
        <Link
          href="/book/calendra"
          className="ns-btn-primary mt-10 inline-flex h-[58px] items-center gap-3 rounded-2xl px-[30px] text-[17px] font-bold hover:-translate-y-px"
          style={{
            boxShadow: `inset 0 1px 0 rgb(255 255 255 / .25), 0 0 0 1px rgb(255 90 100 / .35), 0 18px 50px -14px ${glow(1)}`,
          }}
        >
          {t.bookADemo ?? "Book a demo"}
          <span className="text-lg">→</span>
        </Link>
        <div className="mt-5 flex flex-wrap justify-center gap-x-[18px] gap-y-1.5 font-jetbrains text-xs font-medium leading-[1.4] text-ink-3">
          {[t.heroReassure1, t.heroReassure2].map((r) => (
            <span key={r} className="inline-flex items-center gap-2">
              <span className="text-ok-dot">✓</span>
              {r}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
