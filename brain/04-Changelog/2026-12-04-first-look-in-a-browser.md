---
title: The client portal is driven in a browser for the first time, and four bugs fall out
type: change
status: active
created: 2026-12-04
updated: 2026-12-04
change_type: fix
scope: web
commit: "—"
tags: [web, design, tokens, i18n, testing, verification]
source:
  - apps/web/src/app/globals.css
  - apps/web/src/lib/ns.test.ts
  - apps/web/src/components/Sidebar.tsx
  - apps/web/src/contexts/LanguageContext.tsx
  - apps/web/src/app/(client)/client/business/appointments/page.tsx
related:
  - "[[2026-12-03-client-portal-dark-mode]]"
  - "[[Theming-and-Design-Tokens]]"
  - "[[Backlog]]"
---

# The client portal is driven in a browser for the first time, and four bugs fall out

**Type:** fix · **Scope:** web · **Commit:** `—` · **Date:** 2026-12-04

## A local database, at last

FEAT-25 has been blocked on FIX-18 — "needs a way to sign in as an internal user against a
database that is safe to click around in" — and DISC-27 records that there is no local Postgres,
so nothing rehearses anything.

There is one now. PostgreSQL 16 is in the container; a cluster, `prisma migrate deploy` and the
seed give a full local environment with the API on 4000 and the web app on 3000. **All six
migrations applied cleanly**, including `20261201000000_add_modules_customers_patients_tooth_events`,
which FIX-39 flags as hand-written and unverified — it is verified now, at least against an empty
database.

Everything below was found by **driving the portal with Playwright**, not by reading code. The
whole redesign had shipped on 1,591 green tests without anyone looking at it.

## What looking found

| | What was wrong |
|---|---|
| **`token('brand')` resolved to nothing** | `brand` is a literal in `tailwind.config.ts`, **not** a CSS variable, so `rgb(var(--ns-brand))` was invalid and two primary buttons on the dashboard rendered **white text on white**. Fixed by declaring `--ns-brand` in `globals.css` |
| **Business owners were shown an ADMIN badge** | The platform badge beside the wordmark was unconditional. Harmless in the internal portal it was written for; once both portals shared the block, every client admin saw "ADMIN" |
| **Three languages, English strings** | `allStaff`, `allStatuses` and `bookingStatusDone` existed in no locale, so a Macedonian portal showed "All staff", "All statuses" and "Done". The whole FEAT-28 key set is now in mk/en/sq |
| **The appointments table overflowed its shell** | Measured at 1280: the table wanted **1157px in a 958px** container, so Status and Code were cut off behind a scrollbar |

None of these could fail a test. Every one is visible in the first screenshot.

## A guard for the first one

A misspelt or absent token name is invisible to TypeScript and to every existing test — the
helper happily builds `rgb(var(--ns-nonexistent))` and the browser silently drops it.

`ns.test.ts` now scans every `.tsx` under `src/` for `token('…')` call sites, parses the `--ns-*`
declarations out of `globals.css`, and asserts each name is declared — with a guard test that
fails if the scan finds no call sites at all, so an empty pass cannot look green.
**Mutation-checked:** pointing one call at `token('nonexistent')` fails it.

## The table, measured rather than guessed

Rather than nudging widths until it looked right, the browser reported the real numbers: a 958px
shell and a 1157px table, column by column. Shedding exactly that — the booking code to `2xl`, the
date hint to `lg`, the client and service caps down, the shared `DataTable`'s cell padding from
`px-4` to `px-3`, the staff column to its avatar — lands it at **958 in 958**.

The deposit cell lost its amount in the process, which is what the comps show anyway: the price is
in the column beside it.

## Verified, not asserted

122 real rows render with every column in place, light and dark, **zero console errors** across
seven screens in both modes. The toggle sets `html.dark` under `data-theme-scope="portal"`.

## Tests

`@bookit/web` **504 → 517**; workspace **1,604**.
