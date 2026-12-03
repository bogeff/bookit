---
title: Theming and Design Tokens
type: architecture
status: active
created: 2026-10-13
updated: 2026-12-03
tags: [web, design, theme, config]
source:
  - apps/web/tailwind.config.ts
  - apps/web/src/app/globals.css
  - apps/web/src/app/layout.tsx
  - apps/web/src/lib/theme.ts
  - apps/web/src/lib/ns.ts
  - apps/web/src/contexts/ThemeContext.tsx
  - apps/web/src/components/ThemeToggle.tsx
  - apps/web/src/components/LoginModal.tsx
  - apps/web/src/components/home/PricingSection.tsx
related:
  - "[[ADR-0005-Route-Scoped-Theming]]"
  - "[[ADR-0007-Shared-Portal-Chrome]]"
  - "[[System-Architecture]]"
  - "[[Timezone-and-Localization]]"
---

# Theming and Design Tokens

> The "Night Shift" visual system: which routes are themed, how light/dark is chosen and
> remembered, and which colour names to use. Read this before building public or internal UI.

## Which routes are themed

A route belongs to a **scope**, or to none. The scope decides the storage key and the default.

| Scope | Routes | Default | localStorage key |
|---|---|---|---|
| `site` | `/`, `/about`, `/contact`, `/privacy`, `/terms`, `/cookies` | **dark** | `calendra-theme` |
| `book` | `/book`, `/book/*` — a business's page and all three booking steps | **dark** | `calendra-book-theme` |
| `portal` | `/internal`, `/internal/*`, `/client`, `/client/*`, `/profile`, `/user` | **light** | `calendra-portal-theme` |
| *(none)* | `/login`, `/signup`, `/register`, `/forgot-password` | always light | — |

The scopes are independent: switching the homepage to light leaves a booking page dark.

**Both portals share one scope on purpose.** They share `Sidebar` and `Header`, and an admin who
picks dark and then uses "Log in as" would otherwise be dropped onto a light client portal
mid-session. `/profile` is reachable from both and resolves its sidebar from the user's *role* at
runtime, so a pathname-keyed scope could not tell the two apart anyway.
→ [[ADR-0007-Shared-Portal-Chrome]]

Resolution is `resolveThemeScope(pathname)` in `apps/web/src/lib/theme.ts`. It matches whole path
segments — `/internally`, `/aboutus` and `/bookkeeping` are not themed.

> ✅ **The client portal is fully on the scope as of 2026-12-03** — pages, chrome and the
> light/dark toggle. `/client`, `/profile` and `/user` joined `THEMED_PREFIXES` in the same change
> that put their pages on the tokens, which is the rule this table has always carried.
> → [[2026-12-03-client-portal-dark-mode]]
>
> ⚠️ **The internal portal's *pages* are still `gray-*`.** Its shell has been on tokens since
> FEAT-24, and the scope applies to `/internal`, but everything inside `main` uses `gray-*` and
> `main` deliberately keeps `bg-gray-50`. **The header renders the toggle for the client portal
> only** (`portal === 'client'`), because a toggle on the internal portal would paint a token
> background behind white cards. It appears there in the same change that moves those pages
> across. → [[Backlog]] FEAT-25, and `Header.test.tsx` pins both halves: no toggle for internal,
> a toggle for client.

## How a theme is applied

`applyTheme(scope, mode)` writes three things on `<html>`:

| | Themed | Unthemed |
|---|---|---|
| `class="dark"` | present when mode is dark | removed |
| `style.colorScheme` | `light` or `dark` | cleared (CSS falls back to `light`) |
| `data-theme-scope` | `site`, `book` or `portal` | removed |

It runs from three places:

1. **The inline script in `<head>`** (`THEME_INIT_SCRIPT`, injected by `app/layout.tsx`) — before
   first paint, so a reload never flashes the wrong palette.
2. **`ThemeProvider`**, in a layout effect, whenever client-side navigation changes the scope.
3. **`toggle()`**, wrapped in `document.startViewTransition` when the browser has it and the user
   has not asked for reduced motion.

A `storage` listener keeps other tabs on the same scope in step.

**The inline script duplicates the scope logic in ES5** because it must run before the bundle
loads. Both are generated from `THEMED_PREFIXES` in `theme.ts` — a `[prefix, scope]` table — and
`theme.test.ts` executes the script against 25 route families and compares it with
`resolveThemeScope()`. If you add a themed route, add a row to `THEMED_PREFIXES` — nowhere else.
(`SITE_THEMED_PATHS` was replaced by that table on 2026-10-20.)

`html[data-theme-scope] body` paints the page background from the tokens. Unthemed routes keep the
body's `bg-gray-50`.

## Colour tokens

Semantic names, each an RGB triplet in a CSS variable (`--ns-*`), light on `:root` and dark on
`.dark`. Because the variable changes, **a token class needs no `dark:` variant.**

| Class stem | Use | Dark | Light |
|---|---|---|---|
| `bg` | Page background | `#0D0B0C` | `#F7F4F3` |
| `surface` | Cards, sidebar, dialogs | `#141112` | `#FFFFFF` |
| `surface-hi` / `surface-lo` | Top / bottom of a card gradient | `#1A1516` / `#110E0F` | `#FFFFFF` |
| `well` | Rows inset in a card | `#151213` | `#FAF7F6` |
| `raised`, `bubble` | Avatars, chat bubbles | `#211C1D`, `#262021` | `#F3EEED`, `#F2EDEC` |
| `field` | Input background | `#0F0C0D` | `#FFFFFF` |
| `ink` | Primary text | `#F5F1F0` | `#1B1416` |
| `ink-2`, `ink-3` | Secondary text, field labels | `#D9D2D1`, `#BDB5B4` | `#3D3436`, `#574E50` |
| `muted`, `subtle`, `faint`, `ghost` | Progressively quieter text | `#A59D9C` → `#5A5253` | `#675E60` → `#A39A9C` |
| `line` | Borders and translucent fills — **always with an alpha** | white | `rgb(43 22 26)` |
| `brand` | Brand red, same in both modes | `#E80819` | `#E80819` |
| `accent`, `accent-2` | Red text | `#FF3B4A`, `#FF4A57` | `#E80819` |
| `link` | Links | `#FF6B75` | `#D00716` |
| `danger`, `danger-2`, `danger-3` | Error text, lightest last | `#FF8A93` … | `#C40414` … |
| `ok` / `ok-dot` | Success text / dot | `#7BE3B6` / `#4FD69C` | `#16794A` / `#1F9D63` |
| `warn` / `warn-dot` | Warning text / dot | `#F5C46B` / `#F5B544` | `#8F5B00` / `#D98F0F` |

`line` is the workhorse: `border-line/10`, `bg-line/[.04]`. The same alpha reads correctly in both
modes because the underlying colour flips.

### Glows, shadows, scrims

The design layers red glows and soft shadows whose strength must drop in light mode. Three
multipliers handle that:

| Variable | Dark | Light | Scales |
|---|---|---|---|
| `--ns-glow` | `1` | `.55` | Red glows and tints |
| `--ns-shadow-k` (with `--ns-shadow`) | `1`, black | `.22`, warm brown | Drop shadows |
| `--ns-scrim-k` (with `--ns-scrim`) | `1` | `.55` | Modal backdrops |

Use the helpers in `apps/web/src/lib/ns.ts` for inline styles — `glow(0.5)`, `shade(0.9)`,
`scrim(0.7)`, `line(0.06)` — rather than writing the `calc()` by hand.

## Type

| Family | Tailwind class | Role |
|---|---|---|
| Manrope 400–800 | `font-manrope` | Display and UI |
| JetBrains Mono 400–600 | `font-jetbrains` | Times, numbers, eyebrows, table heads |

Loaded with `next/font/google` in `app/layout.tsx`, `latin` + `cyrillic` subsets, exposed as
`--font-manrope` / `--font-jetbrains` on `<html>`. The client portal does not use them.

## Component classes

Defined in `globals.css` under `@layer components`:

| Class | What it gives |
|---|---|
| `.ns-root` | Put on the root of any Night Shift surface. Sets Manrope and font smoothing, scopes `::selection`, placeholder colour and the reduced-motion kill-switch |
| `.ns-btn-primary` | Red gradient, inset highlight, glow. Size and radius come from utilities |
| `.ns-eyebrow` | Mono, uppercase, red, led by a glowing square |
| `.ns-nav-bar` | The portal sidebar's active item: a 3px glowing red bar on the sidebar's edge, drawn as `::before` so an item needs one class rather than an extra child |

`.ns-root` goes on each chrome component, **not** on the portal layout's wrapper — it sets
Manrope, which would restyle the un-migrated pages inside `main`.

## Breakpoints

The design's breakpoints do not match Tailwind's defaults, so they are written as arbitrary
variants rather than added to the theme:

| Surface | Breakpoints | Written as |
|---|---|---|
| Public site | 860, 1100 | `min-[860px]:`, `min-[1100px]:`, `max-[859px]:` |
| Internal portal | 700, 900, 1100 | `min-[900px]:`, `max-[699px]:` |

**One public-site decision is deliberately not 860: the login modal's bottom sheet.**
`LoginModal` is a bottom sheet below its breakpoint and a centred dialog above it, and that
breakpoint is Tailwind's `sm` (640px), not 860. 860 is a layout breakpoint — it is where the hero
and the header change shape — and reusing it here put every tablet held in portrait (744–834px)
into the sheet, where the dialog reads as stuck to the bottom of the screen. A bottom sheet is a
*phone* pattern, so it ends at phone widths. Changed 2026-12-01 →
[[2026-12-01-tablet-layout-pricing-and-login]]; a test in `LoginModal.test.tsx` pins it, because
the decision exists nowhere but the class list.

**The pricing cards use `md` and `lg` for the same reason** — one card per row on phones, all of
them in a single row from `md` up, with padding and the price size stepped down for the
`md`–`lg` band so four plans stay legible at 768px.

The portal's three are: **700** hides the "Calendra" root of the header breadcrumb, **900** is
where the sidebar stops being an off-canvas drawer, and **1100** is where the collapse toggle's
choice starts being remembered. 900 and 1100 live in `lib/portal-sidebar.ts` as media queries as
well as in the components as variants.

**Both portals now use those three.** The client chrome moved onto them on 2026-12-02 and the
pre-redesign `gray-*` branch in `Sidebar`/`Header` was deleted with its `ns` flag (IMP-31), so
`lg` no longer appears in either component. What is still keyed on the `portal` prop is a real
difference between the two — the client account card, the internal badge counts and user card —
not a style fork. **The client portal's pages have not moved yet**, so `/client` is still absent
from the scope table above and renders the tokens' light values.

## Rules

1. **Never use `gray-*` or raw hex on a themed surface.** Use a token, or the surface breaks in
   one of the two modes.
2. **Never use the tokens on an unthemed surface** expecting dark mode — those routes are forced
   light. Until FEAT-28 that still includes the client portal, `/profile` and `/user`.
3. **Wide decorative glows go inside `overflow-clip`, not `overflow-hidden`.** `hidden` still
   makes a scroll container, which can be scrolled sideways by focus or `scrollIntoView`; `clip`
   cannot. Where the container must scroll vertically (the login dialog), give the glow its own
   small clipping box. Note that `overflow-x: clip` **computes to `hidden` whenever the other
   axis scrolls**, so on a scrolling container (the portal sidebar) the rule cannot be satisfied
   by a class — keep wide glows out of it, or give them their own box. A `box-shadow` is not a
   case for this rule: it never adds to the scroll width.
4. **Scroll effects mutate `style` through a ref**, throttled by `useScrollFrame` — not React
   state — and are switched off under `prefers-reduced-motion`.

## Edge cases

- **The toggle's knob position is driven by the `dark` class, not React state.** State starts at
  the scope default so the first client render matches the server; the stored choice is read after
  mount. Driving the visuals from CSS means they are right on first paint anyway.
- **`color-scheme` is locked to `light` in two places** — the `viewport` export and `html {}` in
  `globals.css` — to stop iOS auto-darkening the client portal. Themed routes override it inline.
- **The login modal is global**, so it renders on unthemed routes too. There it shows its light
  palette, which is correct.

## The shared portal chrome

`Sidebar.tsx` and `Header.tsx` are rendered by three layouts — internal, client and `/profile` —
and are restyled **in place** rather than forked ([[ADR-0007-Shared-Portal-Chrome]]). Each holds
one flag, `const ns = portal === 'internal'`, choosing between the token palette with the portal
breakpoints and the untouched pre-redesign `gray-*` branch:

| | `portal="internal"` | `portal="client"` |
|---|---|---|
| Palette | tokens | `gray-*`, `bg-white` |
| Breakpoints | 700 / 900 / 1100 | `lg` (1024px) |
| Rail / drawer | 76px / 284px | 64px / 288px |
| Extras | search row, ⌘K palette, badges, breadcrumb, language pill, sidebar user card | language flags, header avatar dropdown |

`Sidebar.test.tsx` and `Header.test.tsx` pin **both** branches, so a change meant for one portal
cannot quietly reach the other. FEAT-28 deletes the flag and the old branch; until then the
duplication is tracked as IMP-31.

`/profile` resolves its portal from the signed-in user's role, and passes that same value to
both components — they no longer share a geometry, so a mismatch there would misalign the header
against the sidebar.

## Gaps

- The internal portal's **pages** are not on tokens; its shell is. `main` still paints
  `bg-gray-50`, so the chrome is warm and the content area cool until → FEAT-25
- The client portal, `/profile` and `/user` are not on tokens, and are not yet mapped into the
  `portal` scope. → FEAT-28
- The drawers and modals both portals share — `ActivityLogDrawer`, `OnboardingDrawer`, `Toast`,
  `DatePicker`, `GhostBanner`, `HoverTooltip` — are still in the old light style. → FEAT-29
- `RegisterModal` is still in the old light style and looks out of place over the dark homepage.
- `Button` in `@bookit/ui` paints its primary variant `#F83E5A`, not the brand `#E80819`. → IMP-30
- No visual regression tests; fidelity was checked by eye against the handoff. The booking flow
  had no handoff at all — it extrapolates the homepage. → [[2026-10-20-night-shift-booking-flow]]

## Related

[[ADR-0005-Route-Scoped-Theming]] · [[ADR-0007-Shared-Portal-Chrome]] · [[System-Architecture]] · [[Timezone-and-Localization]] · [[2026-10-13-night-shift-public-redesign]] · [[2026-10-20-night-shift-booking-flow]]
