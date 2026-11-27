---
title: Night Shift redesign — public site, login, theme foundation
type: change
status: active
created: 2026-10-13
updated: 2026-10-13
change_type: feature
scope: web
commit: 5631cdd
tags: [web, design, theme, auth, i18n]
source:
  - apps/web/tailwind.config.ts
  - apps/web/src/app/globals.css
  - apps/web/src/app/layout.tsx
  - apps/web/src/lib/theme.ts
  - apps/web/src/contexts/ThemeContext.tsx
  - apps/web/src/components/ThemeToggle.tsx
  - apps/web/src/components/PublicHeader.tsx
  - apps/web/src/components/PublicFooter.tsx
  - apps/web/src/components/LoginModal.tsx
  - apps/web/src/components/home
  - apps/web/src/app/(public)/page.tsx
related:
  - "[[Theming-and-Design-Tokens]]"
  - "[[ADR-0005-Route-Scoped-Theming]]"
  - "[[Authentication-and-2FA]]"
  - "[[Backlog]]"
---

# Night Shift redesign — public site, login, theme foundation

**Type:** feature · **Scope:** web · **Commit:** `5631cdd` · **Date:** 2026-10-13

## What changed

The public homepage, the public header and footer, the five marketing pages and the login modal
are rebuilt in the dark "Night Shift" design, with a light alternative and a switch between them.
The site defaults to dark and remembers the visitor's choice.

Underneath that sits a new theme layer — semantic colour tokens, two typefaces, and route-scoped
light/dark handling — that the internal portal will reuse when it is redesigned.

**This is the first half of the handoff.** The internal portal (shell + every page) is not
started: [[Backlog]] FEAT-24 and FEAT-25.

Source design: `Calendra Webpage Redesign.zip` on the owner's Desktop
(`design_handoff_calendra_night_shift/`). Its `README.md` is the spec; the two `.dc.html` files
are prototypes, not code.

## Why

Design handoff from the product owner. The previous homepage was a generic light marketing page;
the new one tells the product as "24 hours with Calendra".

## Files touched

**Theme foundation** → [[Theming-and-Design-Tokens]]
- `apps/web/tailwind.config.ts` — `darkMode: "class"`, semantic colours backed by CSS variables,
  `font-manrope` / `font-jetbrains`, `ease-ns`, four keyframes
- `apps/web/src/app/globals.css` — light tokens on `:root`, dark on `.dark`; `.ns-root`,
  `.ns-btn-primary`, `.ns-eyebrow`; reduced-motion kill-switch scoped to `.ns-root`
- `apps/web/src/app/layout.tsx` — loads Manrope + JetBrains Mono via `next/font/google`; inline
  no-flash script in `<head>`; `suppressHydrationWarning` on `<html>`
- `apps/web/src/lib/theme.ts` — **new** — scope resolution, storage keys, `applyTheme()`, and the
  inline script, all built from one set of tables
- `apps/web/src/contexts/ThemeContext.tsx` — **new** — provider + `useTheme()`
- `apps/web/src/components/ThemeToggle.tsx` — **new** — pill and icon variants
- `apps/web/src/lib/ns.ts` — **new** — `glow()` / `shade()` / `line()` helpers for inline styles
- `apps/web/src/lib/useMediaQuery.ts` — **new** — `useMediaQuery`, `usePrefersReducedMotion`,
  `useScrollFrame`
- `apps/web/public/calendra-mark.png` — **new** — 256×256 transparent logo mark from the handoff

**Public site**
- `apps/web/src/components/PublicHeader.tsx` — rewritten: sticky 68px, theme toggle, language
  pill, menu panel below 1100px. Exports `scrollToSection()` and `PUBLIC_HEADER_HEIGHT`
- `apps/web/src/components/PublicFooter.tsx` — rewritten: four columns + faded wordmark
- `apps/web/src/app/(public)/page.tsx` — now only assembles sections and reads `homepage-config`
- `apps/web/src/components/home/` — **new** — `Hero`, `DaySection`, `HowItWorks`, `CtaBand`,
  `PricingSection`, `BrowseSection`, `home-copy.ts`
- `apps/web/src/app/(public)/(marketing)/layout.tsx` and the five pages under it — moved onto
  the tokens so they follow the theme

**Login**
- `apps/web/src/components/LoginModal.tsx` — restyled; forgot-password is now a step inside it
- `apps/web/src/contexts/LoginModalContext.tsx` — `open("forgot")` + `initialStep`
- `apps/web/src/app/RootLayoutClient.tsx` — adds `ThemeProvider`; `?forgot=1` opens the login
  modal on its forgot step; the separate forgot-password modal is no longer mounted
- `apps/web/src/app/(public)/signup/SignupForm.tsx` — one call site adjusted for the new
  `open()` signature

**Copy**
- `apps/web/src/contexts/LanguageContext.tsx` — 25 new keys × 3 languages; `heroTitle` and
  `heroSubtitle` reworded

**Tests**
- `apps/web/src/lib/theme.test.ts`, `apps/web/src/contexts/ThemeContext.test.tsx` — **new**
- `apps/web/src/components/LoginModal.test.tsx` — selectors updated, 23 tests added
- `apps/web/vitest.config.ts` — the three theme files join the coverage scope

## Impact

**Visitors** see a different homepage, dark by default.

**Behaviour that changed, beyond looks:**

| Before | Now |
|---|---|
| Pricing cards had a **"Start now"** button that opened the self-registration modal with the plan preselected | Pricing cards link to **"Book a demo"** (`/book/calendra`). The registration modal is reachable only through `/register` or `?register=1` |
| Forgot-password was its own modal | It is a step of the login modal; a "Forgot password?" link now exists on the sign-in form (it did not before) |
| Escape closed the login modal at any time | Escape and backdrop click are ignored while a request is in flight |
| The close button stayed visible (disabled) during sign-in | It is hidden during any in-flight request |
| Password reveal was an eye icon | It is a text button — "Show" / "Hide" |
| Header was `position: fixed` with a padded `<main>` | Header is `position: sticky`; `<main>` has no top padding |

**Where the build departs from the handoff, and why.** The handoff says to hide any widget the
API cannot feed rather than invent data. That rule was applied in four places:

1. **Business cards show no rating and no free slots.** `GET /public/businesses/search` returns
   `id, slug, name, city, address, logoUrl` and nothing else. Each card is a link with a
   "Book →" chip instead. → FEAT-26
2. **Pricing cards have no one-line description.** `SubscriptionModel` has no such field. The
   slot shows the trial length when a plan has one.
3. **The discount, annual toggle and trial days are kept** although the prototype omits them —
   dropping them would have shown the wrong price for a discounted plan.
4. **The typed search placeholder cycles through city names**, not the prototype's
   "Barber in Skopje". The search matches the whole query against name or city, so that phrase
   returns nothing. → IMP-25

The design's price `null` → "Custom pricing" case cannot occur: `monthlyPrice` is a non-null
`Int`. A zero-price plan keeps its existing treatment (no price shown).

**Developers:** `darkMode: "class"` is now set. No existing code used `dark:` variants, so
nothing else changes. New public or internal UI should use the tokens, not `gray-*`.

## Found along the way

Logged to [[Backlog]], not fixed:

- **FIX-16** — forgot-password posts to `/api/auth/forgot-password`, which does not exist in the
  web app or the API. The flow has never worked; the new step calls the same URL as before and
  shows the same generic error.
- **FIX-17** — `?next=` is stripped from the URL the moment the login modal opens, so the
  post-login return-to-page never happens. Reproduced in the browser.
- **FIX-18** — the Neon database the local `.env` points at lacks two `businesses` columns
  (`allow_double_booking`, `is_online_booking_enabled`); the API logs a Prisma `P2022` from the
  SLA check at boot. A later read-only check showed it is a seeded development database, not
  production.
- **DISC-16** — `ForgotPasswordModal.tsx`, `ForgotPasswordModalContext.tsx` and
  `ForgotPasswordForm.tsx` are now unreferenced.
- **IMP-26** — `apps/web` has no ESLint config, so the handoff's "`lint` passes" cannot be checked.

**Vault drift corrected:** [[Onboarding]] and FEAT-08 said nothing schedules
`checkOnboardingSLA()`. `apps/api/src/index.ts` runs it at boot and hourly.

## Docs updated

- [[Theming-and-Design-Tokens]] — new
- [[ADR-0005-Route-Scoped-Theming]] — new
- [[Authentication-and-2FA]] — login modal steps; forgot-password gap
- [[System-Architecture]] — context provider list
- [[Timezone-and-Localization]] — where homepage mock copy lives
- [[Testing-Standards]] — web coverage scope
- [[Onboarding]] — SLA scheduler correction
- [[Backlog]] — FEAT-23 done; FEAT-24/25/26, FIX-16/17/18, IMP-25/26, DISC-16 added; FEAT-08 struck

## Verification

- `pnpm --filter @bookit/web test:coverage` — 258 tests pass. `LoginModal.tsx` 100% lines / 88%
  branches; `theme.ts`, `ThemeContext.tsx`, `ThemeToggle.tsx` covered. The inline no-flash script
  is executed for real in `theme.test.ts` and checked against `resolveThemeScope()` so the two
  cannot drift apart silently.
- `tsc --noEmit` clean. `next build` succeeds.
- Browser, against the dev server: homepage in dark and light, mk and en, at 390 / 900 / 1280 /
  1440 px — no horizontal scroll at any width. Scroll-driven stage, mobile menu, login modal
  (desktop dialog and mobile bottom sheet), forgot step, `/contact` themed, `/signup` unthemed.
- Pricing and search were checked once against the local API with read-only requests.

**Not verified:** a real sign-in through the new modal. No credentials were entered; the login
and 2FA paths are covered by unit tests only. `next lint` — not configured (IMP-26).
