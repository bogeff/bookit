---
title: Night Shift redesign — internal portal shell
type: change
status: active
created: 2026-10-20
updated: 2026-10-20
change_type: feature
scope: web
commit: eabb3c7
tags: [web, design, theme, portal, i18n]
source:
  - apps/web/src/components/Sidebar.tsx
  - apps/web/src/components/Header.tsx
  - apps/web/src/components/CommandPalette.tsx
  - apps/web/src/app/(internal)/internal/layout.tsx
  - apps/web/src/app/profile/layout.tsx
  - apps/web/src/lib/portal-nav.ts
  - apps/web/src/lib/portal-sidebar.ts
  - apps/web/src/lib/auth-client.ts
  - apps/web/src/lib/ns.ts
  - apps/web/src/app/globals.css
  - apps/web/src/contexts/LanguageContext.tsx
related:
  - "[[ADR-0007-Shared-Portal-Chrome]]"
  - "[[Theming-and-Design-Tokens]]"
  - "[[2026-10-20-night-shift-booking-flow]]"
  - "[[Backlog]]"
---

# Night Shift redesign — internal portal shell

**Type:** feature · **Scope:** web · **Commit:** `eabb3c7` · **Date:** 2026-10-20

## What changed

The internal portal's **chrome** is rebuilt in the Night Shift design: a 256px sidebar that
collapses to a 76px icon rail and becomes an off-canvas drawer on a phone, a sticky blurred 64px
header with a breadcrumb and a language pill, and a ⌘K command palette.

**This is FEAT-24 only — the shell, not the pages.** Everything inside `main` is still the old
`gray-*` markup and moves in FEAT-25.

## Why

The handoff's §5 spec, and the first half of putting every page behind login onto the tokens.
The shell lands first because the pages (~7,500 lines, FEAT-25) need a safe test login that does
not exist yet → FIX-18, FIX-20.

## The decision that shaped the diff

`Sidebar.tsx` and `Header.tsx` are rendered by **three** layouts — internal, client and
`/profile`. [[ADR-0007-Shared-Portal-Chrome]] says to restyle them in place rather than fork
them, with the existing `portal: "client" | "internal"` prop carrying the differences.

So each file now has one flag, `const ns = portal === 'internal'`, and two branches:

| | `portal="internal"` | `portal="client"` |
|---|---|---|
| Palette | colour tokens | `gray-*`, `bg-white`, unchanged |
| Breakpoints | 700 / 900 / 1100 (`min-[900px]:`) | Tailwind `lg` (1024px), unchanged |
| Rail width | 76px | 64px, unchanged |
| Drawer width | 284px | 288px (`w-72`), unchanged |

**The client branch is byte-for-byte the pre-redesign markup.** It has to be: the client portal's
pages are still `gray-*` and `/client` is deliberately *not* in `THEMED_PREFIXES`, so painting
its chrome from tokens would mix two palettes. FEAT-28 deletes the `ns` flag and the old branch
in the same change that puts those pages on tokens.

This is temporary duplication inside one file, which is the lesser evil against two files that
drift. It is already catalogued as **IMP-31** so it is not forgotten.

## The sidebar's three widths

Per handoff §5, implemented in the new `usePortalSidebar()` hook:

| Viewport | Sidebar | Collapse toggle |
|---|---|---|
| ≥ 1100px | 256px or the 76px rail, the user's choice | persisted in `calendra-portal-sidebar` |
| 900–1099px | the rail by default | works, but the choice is **not** remembered — re-entering the band starts as a rail again |
| < 900px | 284px off-canvas drawer over a scrim | hidden — there is nothing to collapse to |

Before the first measurement the hook reports "expanded", which is what the server rendered, so
hydration matches and a wide screen never flashes a rail.

## New files

| File | What it holds |
|---|---|
| `lib/portal-sidebar.ts` | `usePortalSidebar()` — the three widths above, the drawer flag, persistence |
| `lib/portal-nav.ts` | `INTERNAL_PAGES`, `INTERNAL_CONFIG_PAGES`, `internalBreadcrumb()` — one page map read by the sidebar, the header breadcrumb and the palette |
| `lib/auth-client.ts` | `performLogout()` — was inline in `Header`, now shared with the sidebar's user card |
| `components/CommandPalette.tsx` | The ⌘K palette |

## The command palette

⌘K / Ctrl+K from anywhere, Esc or the backdrop to close. Three groups:

- **Businesses** — a live filter against the real `GET /api/v1/internal/businesses?search=`,
  debounced 220ms, capped at 3 before typing and 6 after. A row opens that business.
- **Actions** — invite a business, review pending registrations, open the activity log.
- **Go to** — the five pages plus the five config sections.

Arrow keys wrap, hover moves the selection, Enter runs the selected row. **Every key is handled
on `window`, not on the input**, so the shortcut works from anywhere and the arrows keep working
if focus has left the field.

## Other shell changes

- **Badges.** Businesses carries an amber count of pending registrations, Payouts a red count of
  pending payouts, both refetched on navigation so approving a registration updates them. In rail
  mode a badge becomes an 8px dot, since there is no room for a number.
- **Active item.** Red tint plus a 3px glowing red bar on the sidebar's own edge, drawn by
  `.ns-nav-bar::before` in `globals.css` — a pseudo-element, so an item needs one extra class
  rather than an extra child in eight places.
- **The user card moved from the header to the bottom of the sidebar**, per §5, with the
  profile/logout menu opening upwards. The header keeps the notification bell (restyled) and
  gains the language pill; the client portal's header keeps its avatar dropdown untouched.
- **`ns.ts` gained `scrim(alpha)`**, next to `glow`, `shade` and `line`, for the drawer and
  palette backdrops.
- **Six new translation keys × 3 languages** — `menu`, `searchOrJumpTo`,
  `paletteSearchPlaceholder`, `paletteGoTo`, `paletteActions`, `paletteNoResults`. MK wording is
  the handoff's `calendra-admin-copy.js`.

## Deliberately not done

- **No `ThemeToggle` in the portal header.** The pages are not on tokens; dark mode would show
  white cards on a black page. It lands with FEAT-25.
- **`/client`, `/profile` and `/user` are still absent from `THEMED_PREFIXES`.** They land with
  FEAT-28, together with their pages.
- **`main` keeps `bg-gray-50`.** Until FEAT-25 the chrome is warm (token `bg` is `#F7F4F3`) and
  the content area is cool `gray-50`. The seam is visible and intended to be temporary.

## `/profile` — the one place behaviour changed beyond the internal portal

`/profile` picks its portal from the signed-in user's **role** at runtime, and it was passing
that to `Sidebar` but not to `Header`. That did not matter while both portals shared one
geometry; now they do not, so an internal admin would get a 256px-wide sidebar under a header
offset for 76px. The layout now passes `portal` to both, and its `main` margin follows the same
branch.

Two consequences:

1. **An internal admin sees the new chrome on `/profile`.** That is the point of ADR-0007 — the
   chrome should not change when they click "Profile" — but it does mean `/profile`'s own
   `gray-*` page body sits inside token chrome, exactly as the internal pages do until FEAT-25.
   A **client** user's `/profile` is untouched.
2. **A client user's `/profile` bell now polls `/api/client/notifications`** instead of
   `/api/v1/internal/notifications`, which was returning 403 and silently showing nothing.

## Verified

- `pnpm turbo run test` — 4/4 packages, 405 web tests. `tsc --noEmit` clean. `next build` passes.
  The handoff's checklist also asks for `npm run lint`; there is nothing to run — `next lint` in
  `apps/web` still offers to *configure* ESLint, so no lint has ever run here. That is FIX-21 /
  IMP-26, untouched by this change.
- **New tests:** `CommandPalette.test.tsx` (25), `Sidebar.test.tsx` (29), `Header.test.tsx` (21),
  `portal-sidebar.test.tsx` (13), `portal-nav.test.ts` (10) — 98 in all. Half of the sidebar and
  header tests exist to pin the **client** branch: white shell, `gray-200` hairline, `lg:w-16`,
  the language flags, the header avatar, no search row, no palette, and that neither portal calls
  the other's endpoints. `Header.test.tsx` also asserts that **no theme toggle renders**, so the
  FEAT-25 ordering cannot be broken by accident.
- `CommandPalette.tsx`, `Sidebar.tsx`, `Header.tsx`, `portal-nav.ts` and `portal-sidebar.ts` were
  added to the coverage allowlist in `apps/web/vitest.config.ts`; the package is at 93.8%
  statements / 82.7% branches against the 80% gate.
- **Driven in the browser** at 1280, 1000, 800 and 375px: widths measured at 256 / 76 / 284,
  header and `main` offsets following, the active bar at 3px `#E80819` with its glow scaled to
  0.49 in light mode, the drawer scrim at the light multiplier, no horizontal scroll at any
  width, and `/client/dashboard` unchanged — white chrome, `rgb(229,231,235)` hairline, 256px
  expanded and 64px collapsed.

**One limit worth stating:** there is no internal login that is safe to use (FIX-18 / FIX-20 —
every local `.env` points at production), so the browser pass used a routing-only stub token.
The API rejected it, as it should, which means badge counts, the palette's Businesses group and
the bell rendered empty. Their *rendering* is covered by unit tests with stubbed payloads, but
nobody has yet seen a real number in a real badge. The `/profile`-as-internal-admin path has the
same gap and is covered by unit tests only.

## Found along the way

Logged to [[Backlog]], not fixed:

- **IMP-31** — the `ns` flag and the duplicated client branch inside `Sidebar`/`Header`; delete
  both when FEAT-28 lands.
- **FIX-24** — `BookingTrendChart` on the internal dashboard hydrates with a mismatch
  (`Prop 'style' did not match … height:37.8px vs height:42.6px`): the bar heights are random,
  so the server and client disagree. Pre-dates this change and is visible in the console on every
  dashboard load. Fix it in FEAT-25 when that page is rebuilt.
- **FIX-25** — `/profile` opens its sidebar drawer with no scrim and no tap-outside-to-close. The
  client layout renders one, `/profile` never did; pre-dates this change, easier to notice now
  that an internal admin gets the 284px drawer there.
- **`ActivityLogDrawer` renders `role="dialog"` even while closed**, so any `[role=dialog]` query
  on a portal page finds it first. Noted inside FEAT-29 rather than as its own row.

## Related

[[ADR-0007-Shared-Portal-Chrome]] · [[Theming-and-Design-Tokens]] ·
[[2026-10-20-night-shift-booking-flow]] · [[2026-10-13-night-shift-public-redesign]] · [[Backlog]]
