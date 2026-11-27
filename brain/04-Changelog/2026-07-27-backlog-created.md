---
title: Backlog page created and seeded
type: change
status: active
created: 2026-07-27
updated: 2026-07-27
change_type: docs
scope: vault
commit: "—"
tags: [changelog, vault, backlog, planning]
source: []
related:
  - "[[Backlog]]"
  - "[[CLAUDE]]"
  - "[[2026-07-27-vault-initialized]]"
---

# Backlog page created and seeded

**Type:** docs · **Scope:** vault · **Commit:** — · **Date:** 2026-07-27

## What changed

Added `07-Backlog/` with [[Backlog]] — a single page holding all pending work in four categories:

| | Category | Items | Prefix |
|---|---|---|---|
| 🚀 | New features | 16 | `FEAT-nn` |
| 🔧 | Improvements & changes | 20 | `IMP-nn` |
| ⚠️ | Discrepancies | 15 | `DISC-nn` |
| 🐛 | Fixes | 10 | `FIX-nn` |
| | **Total** | **61** | |

Every item carries an ID, a one-line rationale, the code path, a proposed priority (P1–P3), and a
status (`open` / `next` / `wip` / `blocked` / `done` / `wontfix`).

## Why

The documentation pass on 2026-07-27 surfaced 12 headline gaps, recorded per-note under
`## Gaps`. Scattered across 21 notes they were not actionable — there was no single place to see
what the system owes, or to decide what to do next.

A backlog is also the natural counterpart to the changelog. The vault records what happened; it
had no way to record what *should* happen. Same discipline, opposite tense.

## Files touched

**New**
- `07-Backlog/Backlog.md`
- `04-Changelog/2026-07-27-backlog-created.md` (this note)

**Modified**
- `CLAUDE.md` — added `07-Backlog/` to the folder tree and the folder-selection table; added a
  "Changelog vs Backlog" note; added **rule R6b** (log out-of-scope findings to the backlog);
  extended the session protocol from 7 to 10 steps; replaced the duplicated *Known gaps* list
  with a pointer to [[Backlog]] (rule R3 — link, don't duplicate)
- `Overview.md` — backlog in Start-here; new "What's next" summary table
- `00-Meta/Frontmatter-Template.md` — added the `backlog` type and item-note fields
- `01-Inbox/README.md` — backlog added as a triage destination

## Sourcing

Nothing here is speculative. Every one of the 61 items traces to something read directly in the
codebase during the documentation pass — an unused schema field, a declared-but-unenforced
constant, a divergent calculation, a dead model, a comment describing a guarantee the code does
not provide.

Where an item is an edge case that is **not currently reachable** (FIX-04 UTC day window, FIX-06
DST spring-forward), the row says so, so nobody burns a day on a phantom bug.

## Impact

No runtime impact. Changes the working protocol:

- **Session start** — check [[Backlog]] for known issues in the area you are touching.
- **While working** — out-of-scope findings become backlog rows, not silent fixes or lost notes.
- **Session end** — strike shipped rows, add new findings.

## Notable content

The P1 items cluster into three coherent pieces of work, called out on the page:

1. **Data correctness** — DISC-01 (two deposit calculations, `ceil` vs `round`), DISC-02 (two
   deposit configurations with no precedence rule), DISC-03 (`serviceSnapshot.price` is a string
   on one path and a number on the other).
2. **Security posture** — FIX-01 (dev OTP `000000` accepted whenever `NODE_ENV !== "production"`),
   FIX-02 (hardcoded personal `ADMIN_EMAIL` fallback), DISC-11 (`isOnlineBookingEnabled` hides a
   business from the listing but does not block booking via a direct link), IMP-01 (in-memory
   rate limiting breaks under horizontal scaling).
3. **Completing the product** — FEAT-01 Casys payments → FEAT-02 reminder worker →
   FEAT-03 penalty collection. These are the places where Calendra currently promises something
   it does not do.

DISC-11 was not in the original 12 findings — it surfaced while cross-checking the flag's
behaviour against the endpoints during triage.

## Verification

- All 61 rows cross-checked against the notes they cite.
- Table markup validated: pipe counts consistent across every row (a literal `|` inside DISC-15
  was rewritten, since backticks do not escape pipes in Markdown tables).
- Same-file heading links use Obsidian `[[#Heading|alias]]` syntax rather than HTML anchors,
  which do not resolve reliably with emoji headings.
- Vault-wide link check re-run: no broken links.

## Docs updated

[[Backlog]] (new) · [[CLAUDE]] · [[Overview]] · [[Frontmatter-Template]] · `01-Inbox/README.md` ·
row added to [[Changelog-Index]].
