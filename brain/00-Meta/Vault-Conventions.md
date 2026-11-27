---
title: Vault Conventions
type: meta
status: stable
created: 2026-07-27
updated: 2026-07-27
tags: [meta, convention, naming]
source: []
related: ["[[CLAUDE]]", "[[Frontmatter-Template]]", "[[Change-Logging-Protocol]]"]
---

# Vault Conventions

Mechanics of writing here. The *rules* live in [[CLAUDE]]; this is the *style guide*.

## File naming

| Folder | Pattern | Example |
|---|---|---|
| `02-Domains/`, `03-Architecture/`, `06-Resources/` | `Title-Case-Kebab.md` | `Availability-Engine.md` |
| `04-Changelog/` | `YYYY-MM-DD-lowercase-slug.md` | `2026-07-27-ssrf-guard.md` |
| `05-Decisions/` | `ADR-NNNN-Title-Case.md` | `ADR-0001-Slot-Fit-Check.md` |
| `01-Inbox/` | anything — it is temporary | `random thought.md` |

**Never rename a note casually.** Renaming breaks every `[[link]]` pointing at it. If you must,
use Obsidian's rename (which updates backlinks) and log it as a change.

## Tag taxonomy

Keep the set small and predictable. Prefer an existing tag over a new one.

**Domain tags** — `booking`, `availability`, `auth`, `payments`, `notifications`, `tenancy`,
`onboarding`, `subscriptions`, `reviews`, `audit`, `analytics`

**Layer tags** — `api`, `web`, `mobile`, `db`, `utils`, `ui`, `config`

**Meta tags** — `security`, `convention`, `template`, `moc`, `hub`, `adr`, `changelog`,
`known-gap`, `needs-verification`

Rules: lowercase, kebab-case, no `#` in frontmatter, 2–5 per note.
`needs-verification` is special — it marks a claim not yet checked against source and should be
paired with `status: draft`.

## Linking

- **Link on first mention** of a concept in a note, then use plain text.
- **Forward links are encouraged.** `[[Reminder-Worker]]` before that note exists marks a real gap.
- **Link direction matters.** Specific notes link *up* to hubs; hubs link *down* to specifics.
  Both directions is fine — Obsidian shows backlinks either way.
- **Alias when the sentence needs it:** `[[Cancellation-and-Penalties|the penalty windows]]`.

## Note structure

Domain and architecture notes follow this skeleton:

```markdown
---
(frontmatter)
---

# Title

> One-sentence summary. What this is, in plain language.

## Rules            ← the invariants, as a list or table
## How it works     ← mechanics, diagrams, walkthroughs
## Code map         ← table: concern → file path
## Edge cases       ← what surprises people
## Gaps             ← what is missing or unverified
## Related          ← wiki-links
```

Not every section is mandatory — drop what does not apply. **Keep the order**, so a reader
scanning many notes always knows where to look.

## Diagrams

Obsidian renders Mermaid natively. Use it for anything branching:

````markdown
```mermaid
flowchart LR
  A[Customer picks slot] --> B{OTP verified?}
  B -- yes --> C[Booking created]
  B -- no --> D[Rejected]
```
````

Prefer `flowchart` for processes, `sequenceDiagram` for multi-actor flows,
`erDiagram` for data relationships, `stateDiagram-v2` for lifecycles.

## Code references

Always repo-relative from `bookit-project/`, in backticks, with the symbol when useful:

> The fit-check lives in `packages/utils/src/slots.ts` (`generateSlots`).

Include short snippets only when the *exact* code is the point. Otherwise describe the behaviour
and cite the path — snippets rot, descriptions age better.

## Tone

- Present tense, declarative. "The API rejects…" not "we made it so it rejects…"
- Second person for instructions to a future agent. "Check `businessId` before…"
- No hedging on verified facts. No confidence on unverified ones — mark them `draft`.
- Short sentences. This is reference material, not an essay.
