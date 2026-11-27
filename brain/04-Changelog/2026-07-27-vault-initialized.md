---
title: Second brain initialized
type: change
status: active
created: 2026-07-27
updated: 2026-07-27
change_type: docs
scope: vault
commit: "—"
tags: [changelog, vault, convention]
source:
  - CLAUDE.md
related:
  - "[[CLAUDE]]"
  - "[[Overview]]"
  - "[[Domain-Map]]"
---

# Second brain initialized

**Type:** docs · **Scope:** vault · **Commit:** — · **Date:** 2026-07-27

## What changed

Created the Calendra Obsidian vault at `C:\Users\WFH VM\Desktop\Calendra_brain` and documented
the existing business logic of `bookit-project` from source.

Delivered:

- **[[CLAUDE]]** — vault orientation: goals, folder architecture, rules R1–R9, product
  invariants, active priorities, session protocol.
- **[[Overview]]** — master hub linking every pillar.
- **Folder schema** — `00-Meta`, `01-Inbox`, `02-Domains`, `03-Architecture`, `04-Changelog`,
  `05-Decisions`, `06-Resources`, `99-Archive`.
- **Conventions** — [[Frontmatter-Template]], [[Vault-Conventions]], [[Change-Logging-Protocol]].
- **14 domain notes** covering the whole business logic surface.
- **7 architecture notes** covering structure, data model, API, security, timezone, testing.
- **3 ADRs** reconstructed from code comments and commit history.
- **Reference notes** — [[Glossary]], [[Environment-Variables]].

## Why

The project had no documentation layer beyond `CLAUDE.md` in the repo and inline code comments.
Business rules — the cancellation windows, the OTP bypass cases, the slot fit-check — lived only
in source, so every session re-derived them and every new contributor would have to.

The stated goal is a searchable record of **every** change, however small, plus a reference an
AI agent can read to build correctly without re-deriving the rules each time.

## Files touched

Vault only. In the repo, one addition:

- `bookit-project/CLAUDE.md` — added a "Documentation: the Calendra Vault" section pointing at
  the vault, its structure, and the requirement to log every change.

## Method

Documentation was written from source, not from assumption ([[CLAUDE]] rule R1). Files read:

| Area | Files |
|---|---|
| Schema | `packages/db/prisma/schema.prisma` (27 models) |
| Config | `packages/config/src/{booking,roles,sms}.ts` |
| Utils | `packages/utils/src/{slots,deposit,phone,datetime,slug,calendar}.ts` |
| Services | all 10 in `apps/api/src/services/` |
| Middleware | `auth`, `tenant`, `rate-limit` |
| Lib | `jwt`, `ssrf`, `booking-validation`, `compute-onboarding` |
| Routes | `auth`, `public`, `registration`, `upload` in full; `client` (1,218 lines) and `internal` (1,444 lines) by endpoint map plus targeted reads |
| Web | `middleware.ts`, ghost-mode route handlers |
| Infra | `app.ts`, vitest configs, `.env.example` |

## Impact

No runtime impact. Affects how future sessions work:

- Read [[CLAUDE]] at session start.
- Read the relevant `02-Domains/` note before changing that area.
- Write a changelog entry for every change.

## Notable findings

Documenting the code surfaced gaps worth tracking. All are recorded in the relevant notes under
`## Gaps`, and summarised in [[CLAUDE]] under *Active priorities*:

| Finding | Note |
|---|---|
| Reminder rows are queued but no worker sends them | [[Notifications]] |
| `NotificationPreference` is never consulted | [[Notifications]] |
| Reviews have no submission path; `expiresAt` unenforced | [[Reviews]] |
| Penalties are recorded but never charged | [[Cancellation-and-Penalties]] |
| Two divergent deposit calculations (`ceil` vs `round`) | [[Deposits-and-Payments]] |
| `BusinessBalance` and `PayoutLog` are inert | [[Subscriptions-and-Payouts]] |
| `StaffService` qualification is stored but not used in slot generation | [[Services-and-Staff]] |
| `MAX_ADVANCE_BOOKING_DAYS` declared but unenforced | [[Availability-Engine]] |
| Cyrillic business names produce slugs with no readable stem | [[Business-Registration-Lifecycle]] |
| SMS always sends in Macedonian regardless of user language | [[Notifications]] |
| Rate limiting is in-memory — weakens if scaled horizontally | [[Security-Controls]] |
| `checkOnboardingSLA()` exists but nothing schedules it | [[Onboarding]] |

None were changed — this was a documentation pass. They are logged so they can be triaged.

## Verification

- Every `source:` path was opened and read before being cited.
- Endpoint tables cross-checked against the route files.
- Constants (OTP TTLs, cancellation windows, rate limits, coverage thresholds) quoted from source.
- Notes describing unbuilt behaviour say so explicitly rather than implying it works.

## Docs updated

All notes are new. Index rows added to [[Changelog-Index]] and [[Decision-Index]].
