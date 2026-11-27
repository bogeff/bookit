---
title: Feature-entitlements epic added; double-booking config verified as shipped
type: change
status: active
created: 2026-07-27
updated: 2026-07-27
change_type: docs
scope: vault
commit: "—"
tags: [changelog, vault, backlog, subscriptions, booking]
source:
  - apps/web/src/app/(client)/client/config/availability/page.tsx
  - apps/api/src/routes/client.routes.ts
  - apps/web/src/components/Sidebar.tsx
related:
  - "[[Backlog]]"
  - "[[Manual-Booking-and-Rescheduling]]"
  - "[[CLAUDE]]"
---

# Feature-entitlements epic added; double-booking config verified as shipped

**Type:** docs · **Scope:** vault · **Commit:** — · **Date:** 2026-07-27

## What changed

A request came in to (a) make double-booking configuration-based via a card on
`/client/config/availability`, and (b) capture a strategic direction toward a modular,
per-feature-priced platform.

**(a) was already built.** Verified against source rather than assumed — see below. Two small
real gaps were found and logged instead.

**(b) is new** and became a six-item epic.

### Backlog additions

| ID | Item |
|---|---|
| FEAT-17 | Feature registry — canonical keys for sellable capabilities |
| FEAT-18 | Per-business entitlements |
| FEAT-19 | `requireFeature()` server-side guard |
| FEAT-20 | Feature-aware UI |
| FEAT-21 | Admin entitlement management |
| FEAT-22 | Usage metering for pay-as-you-go |
| IMP-21 | Double-booking control is a switch, not a checkbox (affordance only) |
| FIX-11 | `clientManager` sees config controls that always fail |

Counts: FEAT 16 → 22, IMP 20 → 21, FIX 10 → 11. Total 61 → **69**.

## Why

The requested double-booking behaviour shipped in commit `85f9af9` ("feat: enforce slot fit-check
+ double-booking config"), which [[Changelog-Index]] already records. Re-implementing it would
have duplicated working code. Rule R1 — verify before you write — is what caught this.

The modular/entitlement direction is genuinely new and had no home in the vault.

## Verification of the existing feature

Every element of the request, checked against source:

| Requirement | Status | Evidence |
|---|---|---|
| Card on `/client/config/availability` | ✅ | "Booking rules" card, `page.tsx:336–360` |
| Label "Do not allow double booking" | ✅ | `t.noDoubleBookingLabel`, `LanguageContext.tsx:1405` |
| Message when enabled | ✅ | `noDoubleBookingOnDesc` — "Each time slot can be taken by a single customer only…" |
| Default = no overbooking | ✅ | `Business.allowDoubleBooking` defaults `false`; the switch renders `!allowDoubleBooking`, so it is ON by default |
| Message when disabled | ✅ | `noDoubleBookingOffDesc` — staff may place more than one customer in a slot via "Add appointment" |
| Online booking unaffected | ✅ | The public path never reads the flag (`public.routes.ts` → `createBooking`); the "off" copy says so explicitly |
| Persistence | ✅ | `PATCH /client/business` accepts `allowDoubleBooking` (`client.routes.ts:77`), optimistic update with revert on failure |
| Enforcement | ✅ | Checked in `POST /appointments` and on reschedule in `PATCH /appointments/:id`, inside the transaction |
| Localisation | ✅ | mk / en / sq all present |

Two deviations from the request, both logged rather than assumed away:

- **IMP-21** — rendered as a toggle switch (`role="switch"`), not a checkbox. Behaviour, default,
  and copy are all correct; only the affordance differs.
- **FIX-11** — a real bug found while checking role access. `Sidebar.tsx:208` computes
  `isClientAdmin` and **never uses it**, so the Configuration section renders for `clientManager`.
  `GET /client/business` permits both roles, but `PATCH /client/business` is `clientAdmin`-only —
  so a manager can open the page, click the toggle, see it flip optimistically, then revert with
  "save failed". Affects every control on that page, not just this one.

## The design insight worth keeping

The request surfaced a distinction that will shape the whole epic:

> The double-booking switch is a **client preference** — the business setting its own policy.
> A **feature entitlement** is a different thing: whether the business is permitted to configure
> it at all.

They compose rather than replace each other:
`entitled_to(double_booking) AND business_chose(allow = true)`.

Conflating them means revoking an entitlement silently rewrites a customer's saved settings.
Recorded as design question #1 on the epic, and as a pending decision in [[Decision-Index]].

## Files touched

**New**
- `04-Changelog/2026-07-27-feature-entitlements-epic.md` (this note)

**Modified**
- `07-Backlog/Backlog.md` — epic section with 6 items + 5 design questions; IMP-21; FIX-11;
  new "Strategic direction" section
- `CLAUDE.md` — new "Where the product is heading" block under Active priorities
- `Overview.md` — updated counts; strategic-direction line
- `05-Decisions/Decision-Index.md` — new "Decisions pending" table with the entitlement-model ADR
- `02-Domains/Manual-Booking-and-Rescheduling.md` — documented where `allowDoubleBooking` is
  configured, the inverted control, and the `clientManager` gap

## Impact

No runtime impact — no code changed. The entitlement direction is now recorded where a future
session will read it before adding a capability.

## Docs updated

[[Backlog]] · [[CLAUDE]] · [[Overview]] · [[Decision-Index]] · [[Manual-Booking-and-Rescheduling]] ·
row added to [[Changelog-Index]].
