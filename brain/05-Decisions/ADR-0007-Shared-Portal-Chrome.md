---
title: ADR-0007 — Both portals share one theme scope and one set of chrome components
type: decision
status: active
decision_status: accepted
decided_on: 2026-10-20
created: 2026-10-20
updated: 2026-10-20
tags: [adr, web, design, theme]
source:
  - apps/web/src/lib/theme.ts
  - apps/web/src/components/Sidebar.tsx
  - apps/web/src/components/Header.tsx
  - apps/web/src/app/(internal)/internal/layout.tsx
  - apps/web/src/app/(client)/client/layout.tsx
  - apps/web/src/app/profile/layout.tsx
related:
  - "[[ADR-0005-Route-Scoped-Theming]]"
  - "[[Theming-and-Design-Tokens]]"
  - "[[Backlog]]"
---

# ADR-0007 — Both portals share one theme scope and one set of chrome components

**Status:** accepted · **Decided:** 2026-10-20 · **Amends:** [[ADR-0005-Route-Scoped-Theming]]

## Context

[[ADR-0005-Route-Scoped-Theming]] defined two scopes, `site` and `admin`, on the premise that the
client portal would never be redesigned — the design handoff says so explicitly: *"The client
portal (`(client)/client/*`) and `/profile` are out of scope: they keep their current look, have
no theme toggle and stay light."* [[Backlog]] FEAT-24 followed that premise and instructed:
*"build internal-only components rather than restyling the shared ones."*

The product owner has since asked for **every page behind login** — internal **and** client — to
move onto the Night Shift design. That removes the premise, and two facts then decide the shape:

1. **`Sidebar.tsx` and `Header.tsx` are already shared.** Three layouts render them — internal,
   client and `/profile` — and they already branch on a `portal: "client" | "internal"` prop.
2. **`/profile` cannot be scoped by pathname.** It picks its sidebar from the signed-in user's
   *role* at runtime (`ROLE_PORTAL` in `app/profile/layout.tsx`), so one route serves both
   portals. A pathname-keyed scope cannot tell an internal admin from a client user there.

Impersonation makes the second point concrete rather than theoretical. An internal admin uses
"Log in as" ([[Impersonation-Ghost-Mode]]) and lands in the client portal **in the same browser,
mid-session**. With two scopes that is a jump from the admin's remembered mode to the client
portal's — a black page becoming a white one on a button press.

## Decision

**1. Fork nothing. Restyle `Sidebar.tsx` and `Header.tsx` in place.** This reverses the FEAT-24
instruction. Both portals get the same chrome on tokens; the existing `portal` prop keeps carrying
the differences in menu items and badges, which is what it already does.

**2. One `portal` theme scope covers everything behind login** — `/internal`, `/client`,
`/profile` and `/user` — defaulting to light, with one key `calendra-portal-theme`. It replaces
the `admin` scope. No stored choices are lost: the toggle was never rendered in the internal
portal, so no browser holds a `calendra-admin-theme` value.

**3. The public booking flow gets its own `book` scope**, defaulting to dark like the homepage,
with its own key. It is a customer-facing surface, so it follows the public site's look — but a
visitor's choice on a salon's booking page should not silently restyle the marketing site, and
vice versa.

**4. The scope table is the single source of truth.** `THEMED_PREFIXES` maps a route prefix to a
scope; `resolveThemeScope()` and the ES5 no-flash script are both generated from it, and
`theme.test.ts` runs the script for real against every route family and compares the two.

## Consequences

**Positive**
- An admin who picks dark keeps dark through "Log in as" and through `/profile`.
- `/profile` is consistent for both audiences without needing to know the viewer's role.
- One sidebar and one header to style, test and maintain instead of two near-copies that drift.
- Adding a themed route is one row in `THEMED_PREFIXES`.

**Negative**
- **The two portals can no longer differ in theme.** An internal admin and a salon owner on the
  same machine share one remembered choice. Accepted: they are different people on different
  machines in every real case except impersonation, which is exactly the case this protects.
- **Restyling shared chrome is a wide blast radius.** `Sidebar.tsx` (682 lines) and `Header.tsx`
  (390 lines) render on every page of both portals, so a mistake is visible everywhere rather than
  on one screen. FEAT-24's instruction existed to avoid this; the mitigation is now that both
  portals land on tokens, so there is no un-migrated consumer left behind.

  > **Carried out, 2026-10-20 (FEAT-24).** Both files are restyled in place and are now 1017 and
  > 501 lines, because each carries the token branch *and* the untouched pre-redesign branch,
  > chosen by `const ns = portal === 'internal'`. That is the cost of the two portals landing in
  > separate changes: the client portal's pages are still `gray-*`, so its chrome had to stay as
  > it was. Tests pin **both** branches. FEAT-28 deletes the flag and the old branch (IMP-31).
  > → [[2026-10-20-night-shift-internal-shell]]
- **The migration must not be left half-done.** `/client`, `/profile` and `/user` are deliberately
  *not* in `THEMED_PREFIXES` yet — mapping them before their pages are on tokens would paint a
  token background behind `gray-*` cards. The prefixes and the pages must land together (FEAT-28).

**Neutral**
- The `admin` → `portal` rename touches `theme.ts`, its tests and `ThemeContext.test.tsx` only.
- The shared drawers and modals (`ActivityLogDrawer`, `OnboardingDrawer`, `Toast`, `DatePicker`,
  `GhostBanner`) are rendered by both portals and are tracked separately as FEAT-29.

## Alternatives considered

**Keep two scopes and fork the chrome, per FEAT-24.** Rejected — its premise (the client portal
never changes) no longer holds, and it leaves `/profile` unresolvable and impersonation jarring.

**Three scopes: `admin`, `client`, and `profile` inheriting from the referrer.** Rejected — a
theme that depends on how you arrived at a page cannot be applied before paint, which is the whole
point of the inline script.

**Give `/profile` no scope so it stays light for everyone.** Rejected — a white page in the middle
of an otherwise dark portal is worse than either consistent option.

**One single scope for the whole app, public included.** Rejected — the homepage defaults dark to
sell the product; a work portal defaults light. That difference is the reason scopes exist.

## Related

[[ADR-0005-Route-Scoped-Theming]] · [[Theming-and-Design-Tokens]] · [[Impersonation-Ghost-Mode]] ·
[[2026-10-20-night-shift-booking-flow]] · [[2026-10-20-night-shift-internal-shell]] ·
[[Decision-Index]]
