---
title: Development Workflow
type: meta
status: stable
created: 2026-07-27
updated: 2026-11-27
tags: [meta, convention, workflow, changelog, backlog]
source:
  - .husky/pre-push
related:
  - "[[CLAUDE]]"
  - "[[Change-Logging-Protocol]]"
  - "[[Backlog]]"
  - "[[Changelog-Index]]"
---

# Development Workflow

> How a change moves from idea to shipped-and-documented. One loop, four artefacts, one
> Definition of Done.

## The loop

```mermaid
flowchart LR
    subgraph Before
        A["📋 Backlog<br/>what should happen"] --> B[Pick an item]
        B --> C["📖 Read the domain note<br/>for that area"]
    end
    subgraph During
        C --> D[Code + tests]
        D --> E{Found something<br/>out of scope?}
        E -- yes --> F["📋 New backlog row"]
        F --> D
        E -- no --> G
    end
    subgraph After
        G[Change works] --> H["📖 Update the domain /<br/>architecture note"]
        H --> I["📝 Changelog entry"]
        I --> J["📋 Strike the backlog row"]
        J --> K{Decision with<br/>trade-offs?}
        K -- yes --> L["⚖️ ADR"]
        K -- no --> M[Push]
        L --> M
    end
```

**The four artefacts and their tenses:**

| Artefact | Tense | Answers |
|---|---|---|
| [[Backlog]] | future | What *should* happen |
| Code | present | What the system *does* |
| `02-Domains/` + `03-Architecture/` | present | What is *true* about it now |
| [[Changelog-Index]] | past | What *happened*, and when |
| `05-Decisions/` | timeless | *Why* it is this way |

A change that touches code but not the other four leaves the vault lying. That is the whole
reason for the rule.

## Definition of Done

A change is **not done** until every box is ticked.

- [ ] **Code works** and the tests pass locally
- [ ] **Tests added or updated** for the changed behaviour → [[Testing-Standards]]
- [ ] **Domain / architecture note updated**, `updated:` date bumped
  - including removing the item from that note's `## Gaps` if the change closed it
- [ ] **Changelog entry written** at the right tier (see below) and indexed
- [ ] **Backlog reconciled** — shipped rows struck, new findings added
- [ ] **ADR written** if the change encodes a decision with lasting consequences
- [ ] **Nothing left contradictory** — if the change makes an existing note wrong, that note is
      fixed in the same session

> The last box is the one people skip. A vault that contradicts itself is worse than no vault,
> because it costs a debugging session to discover which half is true.

## Three ways work starts

### 1. From the backlog *(preferred)*
The item already has a code path, a rationale, and a priority. Read it, read the domain note it
links, then work. When done, strike the row and link the changelog note.

### 2. From a request
Something new comes in. **Check [[Backlog]] first** — a surprising amount is already catalogued,
sometimes already built. If it is genuinely new, add a backlog row for it *then* build it, so the
item exists to be struck and linked.

> This is not bureaucracy. On 2026-07-27 a request came in to build a double-booking config card
> that already existed, fully, in three languages. Checking first is what caught it.

### 3. From a discovery
You are fixing X and notice Y is broken. **Do not fix Y.** Add a backlog row and carry on —
rule R6b. Scope creep is how a one-line fix becomes an un-reviewable diff.

## Changelog tiers

Every change gets recorded. Not every change earns a full note.

| Tier | When | What to write |
|---|---|---|
| **Full note** | New feature, behaviour change, security fix, refactor, migration, anything with a trade-off or a risk | `04-Changelog/YYYY-MM-DD-slug.md` using the template, **plus** an index row |
| **Index row only** | Typo, copy tweak, styling nudge, dependency bump, formatting, comment | One row in [[Changelog-Index]]. No separate file |

**The test:** *would someone debugging this in six months want to know why?*
Yes → full note. No → row.

> Tiering exists so the rule survives contact with reality. A forty-line note for a one-line CSS
> fix produces filler, and filler teaches everyone to ignore the changelog. Both tiers satisfy
> "every change is documented" — the record is complete either way.

Full-note shape and field values: [[Change-Logging-Protocol]].

## What "update the documentation" actually means

Vague instructions get ignored. Concretely — for the area you touched:

| You changed | Update |
|---|---|
| A business rule | the `02-Domains/` note — its `## Rules` section first |
| An endpoint | [[API-Surface]] — and the domain note if behaviour changed |
| The schema | [[Data-Model]] — and any domain note describing those fields |
| A constant / config | the note that quotes it (grep the vault for the old value) |
| Something in `## Gaps` | **remove the gap**, and strike the backlog row |
| A security control | [[Security-Controls]] |
| Anything at all | `updated:` on every note you edited |

**Grep the vault before you finish.** If you changed a number — a rate limit, a TTL, a window —
search for the old value. Notes quote real values, so a stale one is a live trap.

## Enforcement

Two layers, neither of which is a substitute for the other.

**1. The rule** — stated in the project `CLAUDE.md` and in [[CLAUDE]] (R6, R6b). This is the layer
that matters most, because Claude reads both files at session start and does most of the changes.

**1b. The test numbers go in the pull request.** While CI's automatic triggers are paused
(IMP-38, until 2026-12-01) no check runs on a push or a PR, so the evidence a reviewer would have
read off a green tick has to be carried by hand: run `pnpm turbo run test` and put the per-package
totals in the PR description. A PR that claims tests pass without naming numbers is an assertion,
not a result.

**2. The `pre-push` hook** — `.husky/pre-push`:

- **Tests: blocking.** A failing test stops the push. Unchanged, and not to be skipped.
- **Documentation: warning only.** If no changelog note is dated today, it prints a reminder and
  lets the push through.

The docs check is a nudge, not a gate — deliberately. The hook checks for a note dated today,
which is a heuristic, not proof.

**The premise changed on 2026-11-27: the vault now lives in the repo at `brain/`.** It used to sit
outside git, which is the reason the check could only ever warn. A real gate is now possible — a
diff that touches `apps/` or `packages/` without touching `brain/04-Changelog/` could fail the
push — and has deliberately **not** been built: the nudge has been working, and a gate that fires
on every typo fix gets bypassed. Revisit if notes start going missing.

> A warning you routinely ignore is worth less than no warning. If it starts firing on every
> push, the fix is to write the notes — or to decide the rule is wrong and change it here.

## Related

[[CLAUDE]] · [[Change-Logging-Protocol]] · [[Backlog]] · [[Changelog-Index]] · [[Decision-Index]] · [[Testing-Standards]]
