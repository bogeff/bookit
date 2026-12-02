"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/contexts/LanguageContext";
import { glow, scrim, shade } from "@/lib/ns";
import {
  CLIENT_GROUPS,
  CLIENT_PAGES,
  INTERNAL_CONFIG_PAGES,
  INTERNAL_PAGES,
  pageLabel,
} from "@/lib/portal-nav";

/**
 * Both portals' Cmd+K / Ctrl+K palette (design handoff section 5).
 *
 * Internal: Businesses (a live filter against the real list endpoint), Actions,
 * and Go-to — every page plus the five config sections.
 * Client: Actions and Go-to only. There is no business search, because a client
 * has exactly one business and the endpoint behind it is internal-only.
 *
 * The component owns the keyboard shortcut, so it stays mounted (rendering
 * nothing) while closed and the layout only has to hold the open flag.
 */

interface BusinessHit {
  id: string;
  name: string;
  city: string | null;
  status: "pending" | "approved" | "suspended";
}

type Tone = "brand" | "warn" | "neutral";

interface PaletteItem {
  id: string;
  label: string;
  sub: string;
  glyph: string;
  tone: Tone;
  run: () => void;
}

interface PaletteGroup {
  label: string;
  items: PaletteItem[];
}

const SEARCH_PATH = "M21 21l-4.35-4.35M17 11a6 6 0 11-12 0 6 6 0 0112 0z";

/** Icon chip background per tone. Brand and warn are solid; neutral is a fill. */
const TONE_CHIP: Record<Tone, { className: string; style?: React.CSSProperties }> = {
  brand: { className: "text-white", style: { background: "#E80819" } },
  warn: { className: "text-white", style: { background: "#B07A1A" } },
  neutral: { className: "bg-line/[.08] text-ink" },
};

export interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Opens the activity log drawer — offered as an action when provided. */
  onActivityLog?: () => void;
  /** Which page map and groups to offer. Defaults to the internal portal. */
  portal?: "internal" | "client";
}

export default function CommandPalette({
  open,
  onOpenChange,
  onActivityLog,
  portal = "internal",
}: CommandPaletteProps) {
  const router = useRouter();
  const { t } = useLanguage();
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const [hits, setHits] = useState<BusinessHit[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  // Each opening starts clean, with the caret in the field.
  useEffect(() => {
    if (!open) return;
    setQuery("");
    setIndex(0);
    const id = window.setTimeout(() => inputRef.current?.focus(), 30);
    return () => window.clearTimeout(id);
  }, [open]);

  // Businesses: live filter against the real endpoint. Internal portal only —
  // the client palette never calls it, so a client session makes no request to
  // an endpoint its role would be refused by.
  useEffect(() => {
    if (!open || portal !== "internal") return;
    const controller = new AbortController();
    const q = query.trim();
    const run = () => {
      const qs = new URLSearchParams();
      if (q) qs.set("search", q);
      fetch(`/api/v1/internal/businesses?${qs.toString()}`, { signal: controller.signal })
        .then((r) => r.json())
        .then((json) => {
          const payload = json?.data ?? json;
          setHits(Array.isArray(payload?.items) ? payload.items : []);
        })
        .catch(() => {
          /* aborted or offline — keep whatever is already on screen */
        });
    };
    // Typing debounces; the first open fetches straight away.
    const id = window.setTimeout(run, q ? 220 : 0);
    return () => {
      window.clearTimeout(id);
      controller.abort();
    };
  }, [open, query, portal]);

  const close = useCallback(() => onOpenChange(false), [onOpenChange]);

  const groups = useMemo<PaletteGroup[]>(() => {
    const q = query.trim().toLowerCase();
    const go = t.paletteGoTo ?? "Go to";
    const actionsLabel = t.paletteActions ?? "Actions";

    const statusLabel = (s: BusinessHit["status"]) =>
      s === "pending"
        ? (t.statusPending ?? "Pending")
        : s === "approved"
          ? (t.statusApproved ?? "Approved")
          : (t.statusSuspended ?? "Suspended");

    const businesses: PaletteItem[] = hits.map((b) => ({
      id: `biz-${b.id}`,
      label: b.name,
      sub: [b.city, statusLabel(b.status)].filter(Boolean).join(" · "),
      glyph: b.name.trim().charAt(0).toUpperCase() || "?",
      tone: "neutral",
      run: () => router.push(`/internal/businesses/${b.id}`),
    }));

    const activityAction: PaletteItem[] = onActivityLog
      ? [
          {
            id: "act-activity",
            label: t.activityLog ?? "Activity log",
            sub: actionsLabel,
            glyph: "◷",
            tone: "neutral" as Tone,
            run: onActivityLog,
          },
        ]
      : [];

    // The internal actions are platform-wide and a client may not take them.
    const actions: PaletteItem[] =
      portal === "internal"
        ? [
            {
              id: "act-invite",
              label: t.inviteABusiness ?? "Invite a business",
              sub: actionsLabel,
              glyph: "+",
              tone: "brand",
              run: () => router.push("/internal/businesses/invite"),
            },
            {
              id: "act-pending",
              label: t.reviewPendingLabel ?? "Review pending",
              sub: actionsLabel,
              glyph: "!",
              tone: "warn",
              run: () => router.push("/internal/businesses?status=pending"),
            },
            ...activityAction,
          ]
        : activityAction;

    const pages: PaletteItem[] =
      portal === "internal"
        ? [
            ...INTERNAL_PAGES.map((p) => ({
              id: `go-${p.href}`,
              label: pageLabel(p, t),
              sub: go,
              glyph: "→",
              tone: "neutral" as Tone,
              run: () => router.push(p.href),
            })),
            ...INTERNAL_CONFIG_PAGES.map((p) => ({
              id: `cfg-${p.href}`,
              label: pageLabel(p, t),
              sub: t.configuration ?? "Configuration",
              glyph: "⚙",
              tone: "neutral" as Tone,
              run: () => router.push(p.href),
            })),
          ]
        : [
            ...CLIENT_PAGES.map((p) => ({
              id: `go-${p.href}`,
              label: pageLabel(p, t),
              sub: go,
              glyph: "→",
              tone: "neutral" as Tone,
              run: () => router.push(p.href),
            })),
            // A grouped page is subtitled with its group, so "Services" and
            // "Documents" are told apart from the top-level entries.
            ...CLIENT_GROUPS.flatMap((group) =>
              group.pages.map((p) => ({
                id: `go-${p.href}`,
                label: pageLabel(p, t),
                sub: t[group.key] ?? group.fallback,
                glyph: "→",
                tone: "neutral" as Tone,
                run: () => router.push(p.href),
              })),
            ),
          ];

    const matches = (it: PaletteItem) => !q || `${it.label} ${it.sub}`.toLowerCase().includes(q);

    // The endpoint has already filtered the businesses; cap the list so the
    // other two groups stay reachable without scrolling.
    const all: PaletteGroup[] = [
      ...(portal === "internal"
        ? [{ label: t.businesses ?? "Businesses", items: businesses.slice(0, q ? 6 : 3) }]
        : []),
      { label: actionsLabel, items: actions.filter(matches) },
      { label: go, items: pages.filter(matches) },
    ];
    return all.filter((g) => g.items.length > 0);
  }, [query, hits, t, router, onActivityLog, portal]);

  const flat = useMemo(() => groups.flatMap((g) => g.items), [groups]);
  const active = Math.min(index, Math.max(0, flat.length - 1));

  // Every key is handled on `window`, not on the input: Cmd+K has to work from
  // anywhere, and the arrows and Enter have to keep working if focus has moved
  // off the field (clicking the list, say).
  const nav = useRef({ flat, active });
  nav.current = { flat, active };

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        onOpenChange(!open);
        return;
      }
      if (!open) return;
      if (e.key === "Escape") {
        e.preventDefault();
        onOpenChange(false);
        return;
      }
      const { flat: items, active: at } = nav.current;
      if (!items.length) return;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setIndex((at + 1) % items.length);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setIndex((at - 1 + items.length) % items.length);
      } else if (e.key === "Enter") {
        e.preventDefault();
        onOpenChange(false);
        items[at].run();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onOpenChange]);

  if (!open) return null;

  const placeholder = t.paletteSearchPlaceholder ?? "Search a business or action…";
  let cursor = 0;

  return (
    <div className="ns-root fixed inset-0 z-[350] flex justify-center p-4 pt-[min(14vh,120px)]">
      <button
        type="button"
        aria-label={t.close ?? "Close"}
        onClick={close}
        className="absolute inset-0 cursor-default backdrop-blur-lg"
        style={{ background: scrim(0.7) }}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={placeholder}
        className="relative w-full max-w-[600px] animate-ad-in self-start overflow-hidden rounded-[20px] border border-line/[.12] bg-well text-ink"
        style={{ boxShadow: `0 40px 120px -30px ${glow(0.45)}, 0 30px 60px -30px ${shade(0.9)}` }}
      >
        <div className="flex items-center gap-3 border-b border-line/[.08] px-[18px]">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            className="h-[18px] w-[18px] flex-none text-accent-2"
            aria-hidden="true"
          >
            <path d={SEARCH_PATH} strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setIndex(0);
            }}
            placeholder={placeholder}
            aria-label={placeholder}
            className="h-[58px] min-w-0 flex-1 border-0 bg-transparent text-base font-medium text-ink outline-none"
          />
          <span className="rounded-md border border-line/[.12] px-[7px] py-1 font-jetbrains text-[10.5px] font-medium leading-none text-subtle">
            ESC
          </span>
        </div>

        <div className="max-h-[min(56vh,440px)] overflow-y-auto p-2">
          {groups.map((group) => (
            <div key={group.label} role="group" aria-label={group.label}>
              <div className="px-2.5 pb-1.5 pt-2.5 font-jetbrains text-[10.5px] font-semibold uppercase leading-none tracking-[.12em] text-subtle">
                {group.label}
              </div>
              {group.items.map((item) => {
                const i = cursor++;
                const selected = i === active;
                const chip = TONE_CHIP[item.tone];
                return (
                  <button
                    key={item.id}
                    type="button"
                    onMouseEnter={() => setIndex(i)}
                    onClick={() => {
                      close();
                      item.run();
                    }}
                    aria-selected={selected}
                    className="flex w-full items-center gap-3 rounded-[11px] p-2.5 text-left"
                    style={selected ? { background: glow(0.12) } : undefined}
                  >
                    <span
                      className={`grid h-[30px] w-[30px] flex-none place-items-center rounded-[9px] text-xs font-extrabold ${chip.className}`}
                      style={chip.style}
                      aria-hidden="true"
                    >
                      {item.glyph}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold">{item.label}</span>
                      <span className="block truncate text-xs text-subtle">{item.sub}</span>
                    </span>
                    {selected && (
                      <span className="font-jetbrains text-[11px] font-medium text-link" aria-hidden="true">
                        {"↵"}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}

          {flat.length === 0 && (
            <div className="p-7 text-center text-sm text-muted">
              {t.paletteNoResults ?? "No results for this search."}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
