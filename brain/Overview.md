---
title: Overview
type: hub
status: active
created: 2026-07-27
updated: 2026-12-01
tags: [moc, hub, calendra]
source: []
related: ["[[CLAUDE]]"]
---

# 🧠 Calendra — Master Index

The single hub for the Calendra second brain. Everything reachable in two clicks.
New to the vault? Read [[CLAUDE]] first — it defines the rules for working here.

> **Calendra** is a multi-tenant SaaS appointment-booking platform for the Macedonian market.
> Businesses (salons, clinics, studios) get a booking page, staff scheduling, and deposit
> handling. The platform operator runs an internal portal for approvals, billing, and support.

---

## 🚦 Start here

| | |
|---|---|
| 📕 [[CLAUDE]] | Vault rules, product invariants, active priorities |
| 🔁 [[Development-Workflow]] | How a change moves from idea to shipped-and-documented |
| 🗺️ [[Domain-Map]] | How every business concept fits together |
| 🏛️ [[System-Architecture]] | Apps, packages, request lifecycle |
| 📋 [[Backlog]] | Features, improvements, discrepancies, fixes — what's next |
| 📝 [[Changelog-Index]] | Every change, newest first |
| 📖 [[Glossary]] | Terms, roles, MK-specific concepts |

---

## 🎯 Core pillars

### Identity & Access
- [[Roles-and-Permissions]] — the five roles and what each may do
- [[Multi-Tenancy]] — `businessId` scoping, `tenantGuard`, cross-tenant defence
- [[Authentication-and-2FA]] — JWT pairs, refresh rotation, TOTP, trusted devices
- [[Impersonation-Ghost-Mode]] — admin "log in as", dual-cookie model, audit guarantee

### The booking engine ⭐
- [[Availability-Engine]] — slot generation, fit-check, granularity, blockers
- [[Public-Booking-Flow]] — customer journey from business page to confirmation
- [[OTP-Verification]] — SMS codes, rate limits, the three bypass cases
- [[Manual-Booking-and-Rescheduling]] — staff-side add/edit, double-booking config
- [[Cancellation-and-Penalties]] — the three time windows and who pays what

### Business operations
- [[Business-Registration-Lifecycle]] — signup → pending → approved → suspended
- [[Onboarding]] — the six completion criteria and the SLA breach watcher
- [[Services-and-Staff]] — service catalogue, staff assignment, schedule overrides
- [[Subscriptions-and-Payouts]] — plans, trials, deposit reconciliation

### Money
- [[Deposits-and-Payments]] — deposit modes, Casys abstraction, payment records
- [[Analytics]] — revenue rollups, trends, the MK-timezone bucketing rule

### Platform services
- [[Notifications]] — SMS templates, email, the in-app bell system
- [[Audit-Logging]] — what is logged, by whom, and where it surfaces
- [[Reviews]] — rating window, moderation, business responses

---

## 🏗️ Architecture

- [[System-Architecture]] — the big picture and request flow
- [[Monorepo-Layout]] — apps, packages, and the dependency direction
- [[Data-Model]] — every Prisma model and its relations
- [[API-Surface]] — the complete endpoint map by router
- [[Security-Controls]] — rate limits, SSRF guard, upload hardening, headers
- [[Timezone-and-Localization]] — `Europe/Skopje` handling and the mk/en/sq stack
- [[Theming-and-Design-Tokens]] — Night Shift colour tokens, light/dark per surface, type
- [[Testing-Standards]] — Vitest, mocking Prisma, the 80% gate
- [[Deployment-Pipeline]] — environments, the CI gate, and what reaches production

---

## 📜 Decisions

- [[Decision-Index]] — all ADRs
- [[ADR-0001-Slot-Fit-Check]] — a service must fit entirely in the gap
- [[ADR-0002-Slot-Granularity]] — grid steps by shortest active service
- [[ADR-0003-Backend-Only-Business-Logic]] — money is never computed client-side
- [[ADR-0004-CI-Gated-Deploys]] — CI is the only path to production
- [[ADR-0005-Route-Scoped-Theming]] — theme is scoped by route, colour lives in tokens

---

## 🔧 Reference

- [[Glossary]] — domain vocabulary
- [[Design-Handoff-Admin-Surfaces]] — every admin screen in both portals, for the designers rebuilding them (the spec for FEAT-25 and FEAT-28)
- [[Environment-Variables]] — every env var and what breaks without it
- [[Environment-Setup-Runbook]] — dashboard steps for the dev and production environments (Neon, Railway, Vercel, GitHub)
- [[Development-Workflow]] — the change lifecycle and Definition of Done
- [[Frontmatter-Template]] — copy this into every new note
- [[Vault-Conventions]] — naming, tagging, linking
- [[Change-Logging-Protocol]] — how to record a change

---

## 📋 What's next

[[Backlog]] holds all pending work in four categories — 🚀 new features, 🔧 improvements,
⚠️ discrepancies, 🐛 fixes. Seeded from the code audit on 2026-07-27; counts below as of 2026-10-13.

| Category | Open | Highest priority |
|---|---|---|
| 🚀 New features | 24 | Casys payments, reminder worker, penalty collection |
| 🔧 Improvements | 26 | Shared-store rate limiting, date-bounded analytics |
| ⚠️ Discrepancies | 16 | Two deposit calculations, snapshot price type, online-booking flag |
| 🐛 Fixes | 18 | Dev OTP bypass outside production, no forgot-password endpoint |

**Strategic direction:** a modular, configuration-driven platform where features can be sold
per client — plans, per-business grants, or metered pay-as-you-go. Epic FEAT-17 → FEAT-22.

---

## 🗂️ Vault status

```dataview
TABLE status, updated, type
FROM "02-Domains" OR "03-Architecture"
SORT updated DESC
```

*(Renders as a live table if the Dataview plugin is enabled; harmless plain text otherwise.)*

**Open threads**
- Casys payment integration — abstraction exists, no live processor wired
- Reminder queue — rows are enqueued, no worker drains them
- Reviews — read paths exist, no submission endpoint
- Mobile app — Expo scaffold only
- Night Shift redesign — public site and login done; internal portal not started (FEAT-24, FEAT-25)
