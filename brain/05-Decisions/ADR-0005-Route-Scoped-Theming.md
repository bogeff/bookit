---
title: ADR-0005 — Theme is scoped by route and carried by CSS-variable tokens
type: decision
status: active
decision_status: accepted
decided_on: 2026-10-13
created: 2026-10-13
updated: 2026-10-20
tags: [adr, web, design, theme]
source:
  - apps/web/src/lib/theme.ts
  - apps/web/tailwind.config.ts
  - apps/web/src/app/globals.css
related:
  - "[[Theming-and-Design-Tokens]]"
  - "[[ADR-0007-Shared-Portal-Chrome]]"
  - "[[System-Architecture]]"
---

# ADR-0005 — Theme is scoped by route and carried by CSS-variable tokens

**Status:** accepted · **Decided:** 2026-10-13

> **Amended 2026-10-20 by [[ADR-0007-Shared-Portal-Chrome]].** The decision below stands; its
> scope list does not. The client portal is now in scope for the redesign, so the `admin` scope
> became `portal` and covers both portals, a `book` scope was added for the booking flow, and
> `SITE_THEMED_PATHS` was replaced by the `THEMED_PREFIXES` table. Current state:
> [[Theming-and-Design-Tokens]].

## Context

The Night Shift redesign brings light and dark modes to two surfaces — the public site and the
internal portal — with different defaults (dark and light) and separately remembered choices. A
third surface, the client portal, must not change at all: it stays light and gets no switch.

All three share one Next.js app, one root layout, one `<html>` element and one Tailwind build.
The login modal is mounted globally and appears over any of them.

The obvious approach is Tailwind's `dark:` variant with a single app-wide theme. It fails twice.
A single theme cannot give two surfaces different defaults. And `dark:` variants would have to be
added beside every colour class in roughly 7,500 lines of internal-portal pages, doubling the class
strings and leaving every missed one as a visible bug in one mode.

## Decision

**1. A route belongs to a theme scope, or to none.** `site` and `admin` each have a default and a
localStorage key. Every other route is unthemed and forced light. The mapping lives in one
function, `resolveThemeScope()`.

**2. Colour is expressed as semantic tokens backed by CSS variables.** `:root` holds the light
values, `.dark` the dark ones. A component writes `bg-surface text-ink border-line/10` once and is
correct in both modes. The `dark:` variant is reserved for the rare case a value has no token.

**3. The theme is applied before paint by an inline script**, generated from the same tables as
the runtime code and tested against it.

## Consequences

**Positive**
- A themed component has one set of classes, not two.
- The client portal is untouched by construction — it never receives `.dark` and uses no tokens.
- Glow and shadow strength adapt through three multiplier variables instead of per-component
  overrides.
- Adding a themed route is a one-line change to `SITE_THEMED_PATHS`.

**Negative**
- **Two colour vocabularies now coexist** — tokens on themed surfaces, `gray-*` on the client
  portal. Using the wrong one compiles and silently breaks a mode.
- The scope logic exists twice: TypeScript, and the ES5 inline script. A test holds them together,
  but it is still duplication.
- Client-side navigation across scopes must swap the palette in a layout effect, or one frame
  paints wrong.
- Complex gradients and shadows are inline styles, because Tailwind arbitrary values containing
  `calc(var())` are unreadable. Themed components are less uniformly "just classes".

**Neutral**
- `darkMode: "class"` is set globally. No existing code used `dark:`, so nothing changed.
- The token names (`ink`, `muted`, `line`, `surface`) follow the design handoff.

## Alternatives considered

**One app-wide theme with `dark:` variants.** Rejected — cannot express per-surface defaults, and
doubles the class surface of every themed component.

**Wrap each themed layout in a `.dark` element instead of putting the class on `<html>`.**
Rejected — the body background, overscroll area, native form controls, scrollbars and the globally
mounted login modal all sit outside any such wrapper. The page would be dark with a light frame.

**A theming library (`next-themes`).** Rejected — it models one theme per app. Two scopes with
separate keys and defaults would have meant fighting it, and the whole job is about eighty lines.

**Port the prototype's scheme** (inline styles with a `var()` fallback per dark value, overridden
on `<html>` in light mode). Rejected — it encodes the palette as ~50 variables named after hex
codes (`--c0D0B0C`), which is unmaintainable outside a generated prototype.

## Related

[[Theming-and-Design-Tokens]] · [[ADR-0007-Shared-Portal-Chrome]] · [[2026-10-13-night-shift-public-redesign]] · [[Decision-Index]]
