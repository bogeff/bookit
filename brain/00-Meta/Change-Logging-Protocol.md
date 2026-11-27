---
title: Change Logging Protocol
type: meta
status: stable
created: 2026-07-27
updated: 2026-07-27
tags: [meta, convention, changelog]
source: []
related: ["[[CLAUDE]]", "[[Changelog-Index]]", "[[Frontmatter-Template]]"]
---

# Change Logging Protocol

> The vault's reason for existing: **every code change gets a note.** This is how.

## The rule

**Every change to `bookit-project` is recorded.** No exceptions — a typo fix and a new subsystem
both get written down.

What differs is *how much*. There are two tiers:

| Tier | When | Write |
|---|---|---|
| **Full note** | New feature, behaviour change, security fix, refactor, migration — anything with a trade-off or a risk | `04-Changelog/YYYY-MM-DD-slug.md` **plus** an index row |
| **Index row only** | Typo, copy tweak, styling nudge, dependency bump, formatting, comment | One row in [[Changelog-Index]] |

**The test:** *would someone debugging this in six months want to know why?*
Yes → full note. No → row.

> Tiering is what makes "document everything" survivable. A forty-line note for a one-line CSS fix
> produces filler, and filler teaches everyone to ignore the changelog. The record stays complete
> either way — the row is still there.

**Also log:** config changes, dependency bumps, CI edits, migrations, and reverts.
**Do not log:** work-in-progress that never landed, or pure vault edits (unless structural).

The full lifecycle this sits inside — including the Definition of Done — is [[Development-Workflow]].

## Naming

```
04-Changelog/YYYY-MM-DD-short-slug.md
```

`2026-07-27-ssrf-guard.md` · `2026-07-27-fix-slot-overflow.md`

Multiple changes on one day → separate notes with distinct slugs. Do not batch unrelated changes
into one entry; batching is what makes a changelog unsearchable.

## Template

```markdown
---
title: Short imperative title
type: change
status: active
created: 2026-07-27
updated: 2026-07-27
change_type: feature
scope: api
commit: 85f9af9
tags: [booking, availability]
source:
  - packages/utils/src/slots.ts
related:
  - "[[Availability-Engine]]"
---

# Short imperative title

**Type:** feature · **Scope:** api · **Commit:** `85f9af9` · **Date:** 2026-07-27

## What changed
Two or three sentences. What is different now that was not before.

## Why
The trigger. A bug report, a rule change, a security finding. Link the decision if there is one.

## Files touched
- `packages/utils/src/slots.ts` — added fit-check overlap test
- `apps/api/src/lib/booking-validation.ts` — mirrored the rule at write time

## Impact
Who notices. Customers, staff, admins, or nobody (internal refactor).
Call out breaking changes and required migrations explicitly.

## Docs updated
- [[Availability-Engine]] — rewrote the fit-check section
- [[ADR-0001-Slot-Fit-Check]] — new

## Verification
How it was proven: tests added, manual check, CI run.
```

### `change_type` values

| Value | Use for |
|---|---|
| `feature` | New user-visible capability |
| `fix` | Corrects wrong behaviour |
| `refactor` | Same behaviour, different structure |
| `security` | Closes a vulnerability or hardens a surface |
| `docs` | Documentation only |
| `chore` | Deps, tooling, CI, formatting |
| `breaking` | Requires a migration or breaks an API contract |

### `scope` values

`api` · `web` · `mobile` · `db` · `utils` · `ui` · `config` · `ci` · `vault`

Multiple scopes → use the primary one, mention the rest in the body.

## After writing the note

1. **Add a row to [[Changelog-Index]]** — newest at the top.
2. **Update the affected domain note(s)** and bump their `updated:` field.
3. **If the change encodes a decision with trade-offs**, write an ADR in `05-Decisions/`
   and link both ways.
4. **If the change contradicts an existing note**, fix that note in the same session.
   Never leave the vault self-contradictory.

## Retroactive entries

Documenting past work is fine and encouraged. Use the **original change date**, not today's,
and note in the body that it was reconstructed:

> *Reconstructed from commit history on 2026-07-27.*

## Quality bar

A good entry answers, six months later, in under a minute:

1. What changed?
2. Why?
3. What might it have broken?

If the note cannot answer all three, it is not finished.

## Related

[[Development-Workflow]] · [[Changelog-Index]] · [[Backlog]] · [[CLAUDE]]
