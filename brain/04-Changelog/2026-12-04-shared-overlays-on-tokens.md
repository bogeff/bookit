---
title: The shared overlays join the tokens, a day later than they should have
type: change
status: active
created: 2026-12-04
updated: 2026-12-04
change_type: fix
scope: web
commit: "—"
tags: [web, design, tokens, night-shift, accessibility, overlays]
source:
  - apps/web/src/components/ActivityLogDrawer.tsx
  - apps/web/src/components/OnboardingDrawer.tsx
  - apps/web/src/components/RegisterModal.tsx
  - apps/web/src/components/DatePicker.tsx
  - packages/ui/src/Drawer.tsx
related:
  - "[[Theming-and-Design-Tokens]]"
  - "[[2026-12-03-client-portal-dark-mode]]"
  - "[[Backlog]]"
---

# The shared overlays join the tokens, a day later than they should have

**Type:** fix · **Scope:** web · **Commit:** `—` · **Date:** 2026-12-04

## The bug this closes was self-inflicted

FEAT-29 said these components **"must move onto tokens in the same pass as whichever portal lands
last, or one portal shows light drawers on a dark page."**

The client portal got dark mode yesterday ([[2026-12-03-client-portal-dark-mode]]) and these did
not move with it. So for a day, a client who switched to dark got a dark page with a white
activity-log drawer, a white onboarding drawer and a white date picker over it — the precise
failure the backlog row had written down in advance.

Recorded rather than quietly fixed, because the lesson is about sequencing: the row named the
dependency, the dependency was read, and the change shipped anyway.

## What moved

`ActivityLogDrawer`, `OnboardingDrawer`, `RegisterModal`, `DatePicker`, `GhostBanner`,
`HoverTooltip` and `Toast`, plus `Drawer`, `Modal` and `Input` in `packages/ui` — 190 class
replacements.

`Badge` is deliberately **not** moved. It is the pre-redesign pill that `StatusPill` replaces, and
it dies with FEAT-25 rather than being restyled on the way out.

## Tooltips and toasts needed an inverse, not a dark

`HoverTooltip` and the activity log's confirmation toast were `bg-gray-900 text-white` — dark in
both modes, which on a dark page is a near-black chip on a near-black field.

They are `bg-ink text-bg` now: **ink is the text colour and bg is the page**, so the pair inverts
with the theme and the chip is always the opposite of what it sits on. The onboarding drawer's
backdrop moved to `scrim()` for the same reason.

The decorative dark gradients in the onboarding drawer's header are left literal, like the brand
red: they are meant to be dark in both modes.

## A closed drawer is no longer a dialog

`Drawer` in `packages/ui` kept `role="dialog"` and `aria-modal` on its panel at all times,
translating it off-screen when closed. Any `[role=dialog]` lookup found it first, and assistive
tech was told a dialog was open when none was.

It now carries `aria-hidden` and `inert` while closed, and drops `aria-modal` and the label with
them. The panel still stays mounted, because it has to slide.

**The existing test was describing the defect as the contract** — it asserted that a closed drawer
still answered `getByRole("dialog")`, with a comment explaining that the role "is still present".
Rewritten, with five tests behind the new behaviour.

`inert` is typed as a boolean by React 19's types and is unknown to React 18's; `packages/ui` and
`apps/web` pin different ones, so the attribute is spread through a cast that satisfies both.

## Tests

`@bookit/ui` **127 → 132**; workspace **1,591**. Three existing tests moved with decisions they
pin: the Drawer test above, and two `Input` assertions on literal border colours.
