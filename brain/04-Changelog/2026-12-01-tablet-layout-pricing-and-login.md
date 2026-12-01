---
title: The public site stops treating tablets as phones
type: change
status: active
created: 2026-12-01
updated: 2026-12-01
change_type: fix
scope: web
commit: "—"
tags: [web, design, responsive, pricing, auth]
source:
  - apps/web/src/components/home/PricingSection.tsx
  - apps/web/src/components/LoginModal.tsx
  - apps/web/src/components/LoginModal.test.tsx
related:
  - "[[Theming-and-Design-Tokens]]"
  - "[[Backlog]]"
---

# The public site stops treating tablets as phones

**Type:** fix · **Scope:** web · **Commit:** `—` · **Date:** 2026-12-01

## What changed

Two independent layout defects with one symptom between them — the 744–860px band, which is
every tablet held in portrait, got the phone layout.

**Pricing cards.** The grid was `flex flex-wrap` with each card `flex-[1_1_250px]`. At 768px the
content box is ~706px, so three cards need 782px and only two fit: four plans wrapped to 2×2. It
is now a column that becomes a single row at `md`, each card `md:flex-1` capped at the same
`max-w-[372px]` as before. Card padding and the price figure step down for the `md`–`lg` band
only, so four cards stay legible at 768px and the desktop layout is byte-for-byte what it was.

**Login dialog.** The modal is a bottom sheet below its breakpoint and a centred dialog above it,
and that breakpoint was `min-[860px]` — above every tablet in portrait. On an iPad the sign-in
box appeared stuck to the bottom edge of the screen with only its top corners rounded. It is now
`sm` (640px), so the sheet ends where phone widths end.

## Why

Both reported from a tablet: the plans "shown in two rows by two plans", and the login popup
"displayed very low".

860px is the public site's own design breakpoint, picked for the hero and the header
([[Theming-and-Design-Tokens]]), and reusing it for the sheet-vs-dialog decision was the mistake.
A bottom sheet is a phone pattern — it exists because a phone's thumb is at the bottom of a tall,
narrow screen. A 768×1024 tablet is neither, so the sheet reads as a dialog that failed to
centre. The rest of the 860px uses are untouched; only the modal's own breakpoint moved.

A phone in landscape (844×390) now gets the centred dialog too, which is the better outcome
there anyway — `max-h-[92vh]` on a 390px-tall viewport left a sheet with almost nothing visible.

## Files touched

- `apps/web/src/components/home/PricingSection.tsx` — grid container, card flex basis, `md`-only
  padding and price size
- `apps/web/src/components/LoginModal.tsx` — `min-[860px]:` → `sm:` on the overlay's alignment
  and padding and on the dialog's radius; comment corrected
- `apps/web/src/components/LoginModal.test.tsx` — one test pinning the breakpoint

## Tests

The modal's breakpoint only exists in the class list, so it is pinned there: the overlay keeps
`items-end` and the dialog `rounded-t-[26px]` by default, gains `sm:items-center` / `sm:p-5` /
`sm:rounded-[26px]`, and asserts `min-[860px]` is gone. `@bookit/web` 418 → 419.

**Measured in a browser rather than argued**, since a class assertion cannot show a layout. The
dev server was run against a throwaway stub of `GET /public/subscription-models` returning four
plans (no local Postgres — DISC-27), and the rendered geometry read back:

| Viewport | Pricing cards | Login dialog |
|---|---|---|
| 375×812 | 4 rows, 339px wide | sheet: `align-items: flex-end`, 0px below, top corners only |
| 768×1024 | **1 row**, 4 × 164px, equal heights | **centred: 259px above, 259px below**, 26px all round |
| 1280×900 | 1 row, 4 × 278px | — |

1280 is unchanged from before the edit, which was the constraint on the pricing fix.

## Impact

Anyone on a tablet. No API change, no data change, nothing to migrate. Phones and desktops render
exactly as they did.

## Docs updated

- [[Theming-and-Design-Tokens]] — the breakpoint table now records that the login modal's
  sheet-vs-dialog decision is the one public-site breakpoint that is *not* 860
- [[Backlog]] — FIX-41 and FIX-42 struck
