---
title: ADR-0013 — Modules are the unit of sale; a module grants feature keys
type: decision
status: active
decision_status: accepted
decided_on: 2026-12-01
created: 2026-12-01
updated: 2026-12-01
tags: [adr, modularity, entitlements, verticals, pricing]
source:
  - packages/db/prisma/schema.prisma
  - packages/config/src/index.ts
related:
  - "[[Vertical-Records-Modules-Research]]"
  - "[[Dental-Chart-Specification]]"
  - "[[ADR-0003-Backend-Only-Business-Logic]]"
  - "[[ADR-0011-Erasure-Is-Anonymisation-In-Place]]"
  - "[[Multi-Tenancy]]"
  - "[[Backlog]]"
---

# ADR-0013 — Modules are the unit of sale; a module grants feature keys

**Status:** accepted · **Decided:** 2026-12-01

> **Accepted by the owner on 2026-12-01.** What acceptance does and does not mean:
> it fixes the *shape* — modules are the sellable unit, keys are the gate, Reservations is the
> base, siblings never depend on each other. **Nothing is built.** It sits in front of
> FEAT-17 → FEAT-22, which are also unbuilt, so the first code written against it is the registry
> itself (FEAT-64) — not a module.

## Context

The owner's model, stated 2026-12-01: **a business has modules. Reservations is on by default.
Other modules are added independently.** A dentist adds dental records; a repair shop adds
vehicles; a restaurant adds tables.

The entitlement epic already on [[Backlog]] (FEAT-17 → FEAT-22) is built on something finer —
**feature keys** like `double_booking`, `ical_sync`, `deposits`, `recurring_appointments`. Those
are switches inside the product, not things a dentist would recognise as a purchase.

So there are two candidate granularities, and the question is whether they are one mechanism or
two. Getting it wrong is expensive in a specific way: if the code gates on the sellable unit, then
repackaging or renaming a product breaks source; if sales has to enumerate individual keys, a new
bundle needs a migration.

**What the competition does is worth knowing, because it is the option we are rejecting.**
[[Vertical-Records-Modules-Research]] covers the market; the sharpest comparison arrived later.
**Appointzy** (`info.appointzy.app`) sells in North Macedonia at **"30 дена бесплатно, потоа од
1500 ден. месечно"** — 30 days free, then from 1500 MKD/month, SMS included, exact price by phone.
It does booking *and* a dental chart, which makes it the closest competitor found so far. And it
has **no module system whatsoever.** Its own words:

> "Ова го добива секоја ординација: стоматолошка, физиотерапевтска или друга. Стоматолозите
> добиваат и забен картон."
> *(Every practice gets this: dental, physiotherapy or other. Dentists also get the dental chart.)*

Its demo form has an "activity" dropdown — dentist, physiotherapist, beauty salon, cardiologist,
other — and the dental chart is simply switched on for dentists. Nothing on the page uses the words
module, add-on, tier or vertical, and nothing describes how a single product serves several
industries. **That is the per-industry-branch approach, and it caps a product at the industries
somebody has hardcoded.** It is also cheap and it works, which is why they are shipping and we are
writing this.

## Decision

**Two levels, one enforcement point.**

1. **A `Module` is what a business buys and switches on. Enabling a module grants a set of feature
   keys. All code gating stays on `requireFeature("key")` (FEAT-19).** The module layer resolves to
   keys and then gets out of the way; it never becomes a second enforcement path.
   *Why:* the two units have different lifetimes. A module is renamed, repriced and rebundled by
   whoever sells it. A key is referenced from source and must be stable for years. Keeping them
   separate is what lets pricing change without a deploy.

2. **Reservations is the base module: always on, not sellable, not disableable.** Everything that
   exists today belongs to it. There is no business with no modules, and no code path has to handle
   that case.

3. **Modules are independent.** A module may depend on the base, and on `records_core` once that
   exists. It may **never** depend on a sibling — no dental→restaurant edge, ever. A test over the
   registry fails on a sibling dependency, because this is the property that decays silently.

4. **Disabling a module hides and refuses. It never deletes.** The guard applies to new writes;
   data written while the module was on survives. This answers the entitlement epic's design
   question 3 at module level. A disabled module's data stays subject to
   [[ADR-0011-Erasure-Is-Anonymisation-In-Place]] — it is dormant, not exempt.

5. **A module declares, in one place:** its stable key; a per-locale name and description; the
   feature keys it grants; the tables it owns (namespaced); its navigation entries; its settings
   surface; and **its ADR-0011 personal-data registry entries.** A test fails when a module ships a
   table holding personal data that the registry does not list — otherwise each new module quietly
   reopens the erasure hole ADR-0011 just closed.

6. **Entitlement stays separate from configuration.** Already the epic's rule; restated here
   because modules make it easier to break. *Does this clinic have the dental module* and *how has
   this clinic configured it* are different questions, and a billing change must never rewrite a
   customer's settings.

7. **An `industry` hint is presentation only.** Like Appointzy's dropdown, knowing a business is a
   dental practice is useful at signup to *suggest* the right modules and to seed a catalogue
   (FEAT-66). It is **never** an authorisation input. Entitlement is the module list, not the
   industry label — otherwise "is a dentist" starts granting access, and that is a role system
   nobody designed.

## Consequences

- **FEAT-17 grows a module layer** above the key registry, and **FEAT-18** resolves
  module → keys when it computes a business's entitlements. Neither is built, so this is a design
  change, not a migration.
- **A vertical becomes a module, not a fork.** This is the whole return on the decision, and the
  thing Appointzy's approach cannot do: a fifth industry costs a module, not a branch.
- **Pricing and packaging change without touching code** — the point of keeping keys stable.
- **Every module ships three things that are easy to forget:** registry entries for its personal
  data, nav/settings surfaces, and its own tests. The declaration in decision 5 exists so they
  cannot be forgotten quietly.
- **More indirection than the product needs today**, with one module live. That is the accepted
  cost, and it is only worth paying because three more modules are already specified
  ([[Backlog]] FEAT-49 → FEAT-62).
- **It does not make Calendra extensible by third parties**, and is not meant to. These are
  first-party modules behind a registry.

## Alternatives considered

1. **Feature keys only; no module layer.** Sales enumerates keys per customer. **Rejected:** every
   repackaging becomes a data migration, and nobody selling to a dentist wants to tick
   `recurring_appointments`.
2. **Modules only; no keys.** Code gates directly on the sellable unit. **Rejected:** splitting,
   renaming or rebundling a module then breaks source, and gating on a marketing name is how you
   end up unable to rename anything.
3. **A branch per industry, as Appointzy does.** Cheapest by a wide margin and demonstrably
   sufficient to ship. **Rejected**, but on a product judgement rather than a technical one: it
   caps the product at the industries already written, and "plug and play across industries" is the
   stated direction. Worth revisiting if the dental module is the *only* one that ever sells — in
   that case Appointzy will have been right and this ADR will have been overhead.
4. **A plugin architecture with runtime-loaded modules.** **Rejected:** enormous, and solves
   third-party extensibility, which is not a goal.

## Related

[[Vertical-Records-Modules-Research]] · [[Dental-Chart-Specification]] ·
[[ADR-0003-Backend-Only-Business-Logic]] · [[ADR-0011-Erasure-Is-Anonymisation-In-Place]] ·
[[Multi-Tenancy]] · [[Decision-Index]] · [[Backlog]]
