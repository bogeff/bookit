---
title: Development workflow formalised; docs reminder added to pre-push
type: change
status: active
created: 2026-07-27
updated: 2026-07-27
change_type: chore
scope: ci
commit: "uncommitted"
tags: [changelog, convention, workflow, ci]
source:
  - .husky/pre-push
  - CLAUDE.md
related:
  - "[[Development-Workflow]]"
  - "[[Change-Logging-Protocol]]"
  - "[[CLAUDE]]"
---

# Development workflow formalised; docs reminder added to pre-push

**Type:** chore · **Scope:** ci · **Commit:** uncommitted · **Date:** 2026-07-27

## What changed

The "document every change" rule already existed in both `CLAUDE.md` files. What was missing was
the process *around* it. Four additions:

1. **[[Development-Workflow]]** — the full loop (backlog → code → docs → changelog → backlog),
   a **Definition of Done** checklist, the three ways work starts, and what "update the
   documentation" concretely means per kind of change.
2. **Changelog tiers** — full note vs index-row-only, with an explicit test for choosing.
3. **A "before you code" step** in the project `CLAUDE.md` — check the backlog and read the
   domain note first. Previously the rule only described what to do *after*.
4. **A non-blocking docs reminder** in `.husky/pre-push`.

## Why

Three real gaps, not one:

- **The rule was one-sided.** It said what to do after a change, never before. The step with the
  highest payoff — checking the backlog before starting — was nowhere.
- **The backlog and changelog were disconnected.** Two hand-maintained lists with nothing stating
  that a shipped change strikes its row, or that a finding becomes one.
- **"Every change gets a full note" does not survive contact with a typo fix.** A six-section note
  for a one-line CSS change produces filler, and filler teaches everyone to ignore the changelog.
  Tiering keeps the record complete without the theatre.

The enforcement level was the user's call. Offered convention-only / warn / block; **warn** was
chosen — the habit without the trap, upgradeable later.

## Files touched

**Repo**
- `.husky/pre-push` — added a documentation reminder after the test chain

**Vault**
- `00-Meta/Development-Workflow.md` — new
- `00-Meta/Change-Logging-Protocol.md` — tiers replace "every change gets a note"
- `CLAUDE.md` (project) — rewrote the mandatory section as before / during / after with a
  Definition of Done, tiers, a grep-the-vault reminder, and the enforcement note
- `CLAUDE.md` (vault) — R6 rewritten for tiers; workflow linked from the session protocol
- `Overview.md` — workflow added to Start-here and Reference

## The hook

```sh
# 1. Tests — BLOCKING (unchanged)
pnpm --filter … test || exit 1

# 2. Docs reminder — WARNS ONLY
VAULT="${CALENDRA_VAULT:-$(git rev-parse --show-toplevel)/../Calendra_brain}"
# warn if 04-Changelog/ has no note dated today; always exit 0
```

**It is a heuristic, not a gate.** The vault lives outside the repo, so git cannot see whether it
was updated — the check looks for a note dated today. `CALENDRA_VAULT` overrides the location.

## Impact

- **Blocking behaviour unchanged.** A failing test still stops the push, and short-circuits before
  the docs check runs.
- **A missing changelog now prints a reminder** and lets the push through.
- **On a machine without the vault**, the check is silent — no false alarms for a future
  contributor who does not have it checked out.

## Verification

Extracted the docs-check half and ran it in three states:

| Case | Expected | Result |
|---|---|---|
| Note dated today exists | silent, exit 0 | ✅ silent, exit 0 |
| Vault present, no note for today | warning, exit 0 | ✅ warning printed, exit 0 |
| Vault directory absent | silent, exit 0 | ✅ silent, exit 0 |

Test-chain logic checked separately: failure at any position exits 1, and short-circuits before
the docs check emits anything.

## Also in this change: date correction

All 45 vault notes were stamped `2026-07-25`; the actual date is **2026-07-27**. Corrected across
every `created:` / `updated:` field and in-body reference, and the three changelog notes were
renamed (`2026-07-25-*.md` → `2026-07-27-*.md`) with their index links updated.

A documentation system whose whole value rests on accurate dating cannot carry a two-day drift in
its own filenames.

## Docs updated

[[Development-Workflow]] (new) · [[Change-Logging-Protocol]] · [[CLAUDE]] · [[Overview]] ·
project `CLAUDE.md` · row added to [[Changelog-Index]].
