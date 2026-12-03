---
title: The client portal joins the theme scope, and the last of its blind error states go
type: change
status: active
created: 2026-12-03
updated: 2026-12-03
change_type: feature
scope: web
commit: "—"
tags: [web, design, theme, night-shift, client-portal, accessibility]
source:
  - apps/web/src/lib/theme.ts
  - apps/web/src/components/Header.tsx
  - apps/web/src/app/(client)/client/layout.tsx
  - apps/web/src/app/profile/layout.tsx
related:
  - "[[Theming-and-Design-Tokens]]"
  - "[[ADR-0007-Shared-Portal-Chrome]]"
  - "[[ADR-0014-Gated-Writes-Read-Only-Gated-Reads-Hidden]]"
  - "[[Backlog]]"
---

# The client portal joins the theme scope, and the last of its blind error states go

**Type:** feature · **Scope:** web · **Commit:** `—` · **Date:** 2026-12-03

## What changed

`/client`, `/profile` and `/user` are in `THEMED_PREFIXES`. **FEAT-28 closes.**

Until this change the client pages *used* the tokens but the scope was never applied, so they
rendered the light values and nothing else — the tokens were inert. The prefixes and the pages
landing together is the rule the route table has carried since FEAT-24, and this is the change
that satisfies both halves of it.

## One scope across both portals

Not two. An admin who picks dark and then uses **log in as** would otherwise be dropped onto a
light client portal mid-session, and `/profile` resolves its sidebar from the user's role at
runtime, so a pathname-keyed scope could not tell the two apart anyway
([[ADR-0007-Shared-Portal-Chrome]]). A test now crosses `/internal/dashboard` →
`/client/dashboard` and asserts the remembered choice survives.

## The toggle is client-only, on purpose

`Header` renders `ThemeToggle` behind `portal === 'client'`.

The internal portal's **pages** are still `gray-*` until FEAT-25, and a toggle there would paint a
token background behind white cards — the hazard [[Theming-and-Design-Tokens]] has warned about
since the shell shipped. `Header.test.tsx` pins both halves now: no toggle for internal, a toggle
for client.

`main` in the client and `/profile` layouts also stopped painting `bg-gray-50`. With the scope
live, `html[data-theme-scope] body` paints from the tokens, and a hardcoded light grey over it
would have been a white band under a dark page. **The internal layout keeps its `bg-gray-50`
deliberately**, for as long as its pages need it.

## The last of IMP-41 on this side

Six screens still caught a failed load into a transient toast and then rendered empty: schedule,
business profile, employees, availability, services and billing. Each has a retryable loader and
an `ErrorState` with a **Try again**.

With the dashboard and the appointments list already done, **every client screen can now tell a
failure from an absence.** The internal portal still cannot; that closes with FEAT-25.

## What is deliberately not done

The **seven orphaned Phase-2 pages** — `client/staff/*`, `client/services/*` and
`client/settings` — are not restyled. Nothing links to them, they are English-only, and DISC-29
rehomes their three live capabilities onto Employees, Availability and Services rather than
keeping the pages. Styling them would be work thrown away.

The **internal portal** is untouched throughout: its pages, its error states and its toggle are
all FEAT-25.

## Tests

`@bookit/web` **501 → 504**; workspace **1,586**. Three test files moved with decisions they pin:
`theme.test.ts` (the route families, and that `/clientele` and `/profiles` still match nothing),
`ThemeContext.test.tsx` (`/client` is no longer scopeless, plus the new cross-portal test) and
`Header.test.tsx`, which needed a `ThemeContext` mock once the header rendered a toggle.
