---
title: Night Shift redesign — public business page and booking flow
type: change
status: active
created: 2026-10-20
updated: 2026-10-20
change_type: feature
scope: web
commit: 5151738
tags: [web, design, theme, booking, i18n]
source:
  - apps/web/src/lib/theme.ts
  - apps/web/src/components/book
  - apps/web/src/app/(public)/book/[businessSlug]
  - packages/ui/src/TimeSlotGrid.tsx
  - apps/web/src/contexts/LanguageContext.tsx
related:
  - "[[Theming-and-Design-Tokens]]"
  - "[[ADR-0007-Shared-Portal-Chrome]]"
  - "[[Public-Booking-Flow]]"
  - "[[Backlog]]"
---

# Night Shift redesign — public business page and booking flow

**Type:** feature · **Scope:** web · **Commit:** `5151738` · **Date:** 2026-10-20

## What changed

A business's public page and all three steps of the booking flow — service, time, details — are
rebuilt in the Night Shift design, following the homepage pattern: dark by default with a light
alternative, a 56px grid under a resting red spotlight, Manrope for UI and JetBrains Mono for
times, prices and codes.

Underneath, the theme layer grew a third scope and the second one was renamed, settling the shape
for the two portals that follow. → [[ADR-0007-Shared-Portal-Chrome]]

**This is FEAT-27 only.** The internal portal (FEAT-24, FEAT-25), the client portal (FEAT-28) and
the shared drawers (FEAT-29) are not started.

## Why

The product owner asked for the public business page to follow the homepage redesign, and for
every page behind login to follow after it. The booking flow is **not in the design handoff** —
the handoff covers the homepage, the login modal and the internal portal only — so the visual
decisions here are extrapolated from the homepage rather than specified.

## Theme scopes

| Scope | Routes | Default | Key |
|---|---|---|---|
| `site` | `/`, the five marketing pages | dark | `calendra-theme` |
| `book` | `/book/*` | **dark** | `calendra-book-theme` *(new)* |
| `portal` | `/internal/*` (plus `/client`, `/profile`, `/user` with FEAT-28) | light | `calendra-portal-theme` *(renamed from `admin`)* |

`SITE_THEMED_PATHS` is replaced by `THEMED_PREFIXES`, a prefix → scope table that now generates
both `resolveThemeScope()` and the ES5 no-flash script. Adding a themed route is one row.

The rename loses nothing: the internal portal never rendered a toggle, so no browser holds a
`calendra-admin-theme` value.

## Files touched

**Theme foundation**
- `apps/web/src/lib/theme.ts` — three scopes; `THEMED_PREFIXES` replaces `SITE_THEMED_PATHS`;
  the inline script is generated from the table rather than hand-written per scope
- `apps/web/src/lib/theme.test.ts` — rewritten; 26 tests, including table-integrity checks and a
  script-vs-resolver comparison over 25 route families
- `apps/web/src/contexts/ThemeContext.test.tsx` — `admin` → `portal`; `/book` is now themed

**New components** — `apps/web/src/components/book/`
- `BookingChrome.tsx` — `BookingShell` (background, sticky 68px header, footer) and the share button
- `BusinessProfile.tsx` — the business identity card, `full` and `compact` variants
- `BookingSteps.tsx` — the three-step rail
- `CodeInput.tsx` — six single-digit OTP boxes with auto-advance, paste and auto-submit
- `ui.tsx` — `BookCard`, `BookButton`, `BookGhostButton`, `BookField`, `ErrorBox`, `NoticeBox`,
  `BackLink`, `EmptyState`, `CallButton`, `Spinner`
- `dates.ts` — MK/EN/SQ month and weekday tables, `formatLongDate`, `formatSkopjeTime`

**Booking flow** — `apps/web/src/app/(public)/book/[businessSlug]/`
- `BookingPageContent.tsx` — 546 → 243 lines; service list, staff picker and empty states
- `BusinessNotFound.tsx`, `slots/SlotPicker.tsx`, `slots/[serviceId]/page.tsx`,
  `confirm/page.tsx`, `confirm/ConfirmBooking.tsx` — moved onto tokens
- `confirm/BookingSummary.tsx` — **new**; what is being booked, above the form
- `BookingHeader.tsx` — **deleted**, replaced by `BusinessProfile`

**Shared**
- `packages/ui/src/TimeSlotGrid.tsx` — tokens; a `data-state` attribute and `aria-pressed` replace
  styling-by-hex. Sole consumer is `SlotPicker`
- `apps/web/src/contexts/LanguageContext.tsx` — 8 new keys × 3 languages

## Three duplications removed

The redesign collapsed markup that had already drifted apart:

1. **The business header existed twice** — `BookingHeader.tsx` (slot and confirm pages) and an
   inline copy in `BookingPageContent.tsx`. Only one of the two handled a broken logo URL. Now
   one `BusinessProfile`, and the later steps use its `compact` variant.
2. **Month and weekday names existed three times** — `SlotPicker` and `ConfirmBooking` held
   hand-written MK/SQ arrays while `confirm/page.tsx` used `toLocaleDateString("mk-MK")`. The
   `Intl` path is the odd one out and was wrong on any Node without full ICU, which falls back to
   English. All three now use `components/book/dates.ts`.
3. **The six-box OTP input** is now a component. `LoginModal` still holds an inline copy → IMP-29.

## Behaviour that changed, beyond looks

| Before | Now |
|---|---|
| OTP was one 6-character text field | Six single-digit boxes: auto-advance, Backspace steps back, paste fills all, auto-submits on the sixth digit |
| No step indicator | A three-step rail on every step, driven by the route |
| The full business profile — description, every opening hour — repeated on all three steps | Full on the business page, compact on the slot and confirm steps |
| The confirm page showed service/staff/time in a plain pill | A `BookingSummary` card, with the time in mono |
| No footer in the booking flow | "Powered by Calendra" with privacy and terms links |
| Slot chips were styled by hex and asserted on in tests by class name | Styled from tokens; state exposed as `data-state` and `aria-pressed` |

**Deliberately unchanged.** Every endpoint, payload and branch of the booking logic is as it was.
In particular the client-side `otpCode !== "000000"` check in `ConfirmBooking` is **kept exactly**
— it is the development OTP bypass, already catalogued as a P1 fix, and a visual pass is the wrong
place to change an auth path. (While this work was in progress another session added
`OTP_DEV_BYPASS` as a server-side env gate, which the preserved client check matches.)

## Found along the way

Logged to [[Backlog]], not fixed:

- **IMP-29** — `LoginModal` carries its own inline copy of the six-box code input. It is at 100%
  line coverage, so extracting it means rewriting its tests; left for a pass of its own.
- **IMP-30** — `Button` in `@bookit/ui` paints its primary variant `#F83E5A`, while the brand red
  everywhere else is `#E80819`. Pre-dates this change; visible wherever the client portal uses a
  primary button. The booking flow sidesteps it by not using `Button` at all.

**Not a backlog item, but worth recording:** this change was written while another session was
working in the same checkout on `isOnlineBookingEnabled` gating, the OTP dev bypass, password
reset and the reminder worker. Two files ended up shared, and the split is not clean:

- **`BookingPageContent.tsx` carries both.** That session wrote its "online booking is off" empty
  state on top of this redesign, reusing the `EmptyState` component from `components/book/ui.tsx`.
  The two changes are interleaved in the rewritten file, so commit `5151738` contains the
  gating (DISC-11) as well as the redesign.
- **The 8 × 3 new translation keys landed in someone else's commit.** They were added to
  `LanguageContext.tsx` here, but a peer session committed that file before this one was made, so
  `poweredByCalendra`, `stepService`/`stepTime`/`stepDetails`, `chooseTime`, `dateLabel`,
  `bookingProgress` and `stepCurrent` are attributed to `b6444cd`/`45a41fb`, not to `5151738`.

Neither is a defect — both are what a shared checkout with no worktrees produces. See the
`concurrent-sessions-one-checkout` memory.

## Docs updated

- [[ADR-0007-Shared-Portal-Chrome]] — new; amends [[ADR-0005-Route-Scoped-Theming]]
- [[Theming-and-Design-Tokens]] — scope table, `book` scope, `admin` → `portal`, the rules
- [[Public-Booking-Flow]] — code map, the new component layout
- [[Backlog]] — FEAT-27 struck; FEAT-28/29 and IMP-29/30 added; FEAT-24 amended

## Verification

- `pnpm turbo run test` — 4 packages green. Web 287 tests (was 267): `CodeInput.test.tsx` is new
  with 20, `theme.test.ts` grew to 26. `@bookit/ui` 84 pass with the rewritten `TimeSlotGrid`
  assertions.
- `tsc --noEmit` clean. `next build` succeeds; all four `/book/*` routes build.
- **Browser, against the local API and the seeded dev database.** Walked the whole flow end to
  end at 1280px and 375px: business page → staff picker → calendar → slot grid → details → OTP →
  confirmation dialog with a real booking code. Dark and light both checked; `data-theme-scope` is
  `book` with its own storage key, independent of the homepage's. No console errors. No horizontal
  scroll at 375px (`scrollWidth === innerWidth === 375`).
- One regression caught and fixed in the browser: the language pill was hidden below 420px, which
  would have left a mobile customer unable to switch language. It is now shown at every width, as
  on the homepage.

**Not verified:** the deposit flow (no seeded service has `noShowDeposit` set, so the payment step
was not reachable) and the `SLOT_CONFLICT` popup (needs two concurrent bookings). Both are
token-only edits to branches whose logic is untouched, but neither has been seen rendered.
