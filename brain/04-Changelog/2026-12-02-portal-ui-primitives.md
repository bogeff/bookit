---
title: The portal primitives — one card, one table, and an error state that exists
type: change
status: active
created: 2026-12-02
updated: 2026-12-02
change_type: feature
scope: ui
commit: "—"
tags: [ui, design, tokens, night-shift, accessibility, i18n]
source:
  - packages/ui/src/StatusPill.tsx
  - packages/ui/src/EmptyState.tsx
  - packages/ui/src/ErrorState.tsx
  - packages/ui/src/Skeleton.tsx
  - packages/ui/src/Card.tsx
  - packages/ui/src/DataTable.tsx
  - packages/ui/src/Button.tsx
  - packages/ui/src/index.ts
related:
  - "[[Design-Handoff-Admin-Surfaces]]"
  - "[[Theming-and-Design-Tokens]]"
  - "[[Backlog]]"
---

# The portal primitives — one card, one table, and an error state that exists

**Type:** feature · **Scope:** ui · **Commit:** `—` · **Date:** 2026-12-02

## What changed

Six new components in `packages/ui/src`, all on Night Shift tokens, and `Button` moved onto them:

| Component | Replaces |
|---|---|
| `StatusPill` | `Badge`, for both portals |
| `EmptyState` | Ad-hoc "No data yet" strings |
| `ErrorState` | Nothing — there was no error state anywhere |
| `Skeleton`, `SkeletonTable` | Ad-hoc spinners |
| `Card` | Two card systems |
| `DataTable` | Two table systems |

This is the foundation layer of FEAT-28, built before any screen so the screens have one thing
each to use. It closes the structural half of **F-7** (one card, one table, one empty state) and
gives **IMP-41 / F-8** somewhere to land.

## Two decisions worth the words

### `DataTable` makes `error` and `empty` required props

Not optional with a default. The type refuses a table that has not decided what a failure looks
like.

IMP-41 exists because every portal fetch was `.catch(() => [])`, so a failed request and an empty
result rendered identically — which is why the 402 outage from 17 Nov to 1 Dec showed the operator
a platform with **zero businesses** rather than one it could not reach. That is a convention
problem, and conventions are forgotten one screen at a time. Putting both nodes in the type makes
the rule structural: the next person to add a table cannot skip the decision, because it will not
compile. A test pins that `isError` wins over the empty branch — a failure is not an empty list.

### No labels live in the shared package

`StatusPill` takes already-translated children and exports `bookingStatusTone` /
`businessStatusTone`, which map a status to a **tone** and nothing else.

The component it replaces does the opposite: `Badge.tsx` hardcodes `"Pending"`, `"Cancelled"`,
`"No Show"` in English, inside a package shipped by a product that sells in **mk/en/sq** with
Cyrillic first. No locale switch can reach a string baked into a shared component, so those pills
were English on a Macedonian screen by construction. The new pill cannot acquire that bug.

`Badge` stays for now — the internal portal still uses it, and it goes when FEAT-25 lands.

## IMP-30, fixed on the way

`Button` `variant="primary"` painted `#F83E5A`. The brand red is `#E80819`, everywhere else,
including the designs that arrived today, which sample `#E50819`. The whole component is on tokens
now (`bg-brand`, `bg-surface`, `text-ink-2`, `border-line/15`, `bg-danger`) rather than `gray-*`
and raw hex, so it will not break in dark mode when the portal scope lands. Three class assertions
in `Button.test.tsx` were updated to match — they pin the decision, so they had to move with it.

## Why now: the design delivery

The designers' zip arrived today and was audited (see the index row below). The screens are good
and all 24 are present; what did not arrive is the design system — no Figma, no token set, no
dark theme, no component library, and **no empty, loading or error states for any admin screen**.

Building the primitives first is the response to that. The states were going to be ours to design
either way, and the token mapping turned out to be nearly free: the designs sample `#1B1416` for
primary text, which is exactly the existing `ink` token, so they were drawn **on top of** Night
Shift rather than beside it, and `--ns-*` already carries dark values for every semantic colour.
The expensive gaps are the states and the overlays — which is what the gap report asks for first.

## Tests

`@bookit/ui` **84 → 127** (+43), 13 files. Full suite green: **78 files, 1,501 tests** —
`@bookit/config` 25, `@bookit/utils` 235, `@bookit/api` 695, `@bookit/ui` 127, `@bookit/web` 419.

**+43 in `ui` is the honest delta.** The other packages' totals include a concurrent session's
dental-chart work carried in the `cb92fa7` WIP commit, not anything from this change.

## Found on the way

**FIX-43, P2** — `ToothSurfaceDiagram.tsx` arrived in `cb92fa7` with no test file, 141 uncovered
lines, and it is the only thing holding `@bookit/ui` under its coverage gate:
`test:coverage` reports lines **78.5%** against the 80% threshold and exits 1. Filed rather than
fixed, per the scope rule.

Worth knowing *why* nobody noticed: `.husky/pre-push` runs `test`, not `test:coverage`, so the
hook is green; the gate that catches it is CI, whose automatic triggers have been paused since
IMP-38. It is invisible to every check that currently runs.

## Not done here

The screens themselves, the nav restructure, the theme-scope migration, and the shared drawers and
toast (FEAT-29). `Badge` is not deleted. No route joined `THEMED_PREFIXES` — the prefixes and the
pages land together, or a token background paints behind `gray-*` cards.
