---
title: Frontmatter Template
type: meta
status: stable
created: 2026-07-27
updated: 2026-07-27
tags: [meta, convention, template]
source: []
related: ["[[Vault-Conventions]]", "[[CLAUDE]]"]
---

# Frontmatter Template

Every note in this vault opens with a YAML frontmatter block. No exceptions.
It is what lets an agent (and Obsidian's Dataview) reason about the vault without reading
every note in full.

## The standard block

Copy this verbatim into any new note:

```yaml
---
title: Human Readable Title
type: domain
status: draft
created: 2026-07-27
updated: 2026-07-27
tags: [booking, api]
source:
  - apps/api/src/services/booking.service.ts
related:
  - "[[Availability-Engine]]"
  - "[[Cancellation-and-Penalties]]"
---
```

## Field reference

| Field | Required | Purpose |
|---|---|---|
| `title` | ✅ | Human-readable title. May differ from the filename. |
| `type` | ✅ | Note category — drives folder placement. See values below. |
| `status` | ✅ | Trust level of the content. See values below. |
| `created` | ✅ | `YYYY-MM-DD`. Never changes after creation. |
| `updated` | ✅ | `YYYY-MM-DD`. **Bump on every edit.** |
| `tags` | ✅ | Lowercase, kebab-case. 2–5 tags. See [[Vault-Conventions]]. |
| `source` | ⬜ | Repo-relative code paths this note documents. **Required for `domain` and `architecture` notes.** |
| `related` | ⬜ | Wiki-links to sibling notes. Feeds the graph view. |

### `type` values

| Value | Lives in | Meaning |
|---|---|---|
| `hub` | root | Index / map-of-content note |
| `meta` | `00-Meta/` | Rules about the vault itself |
| `inbox` | `01-Inbox/` | Unsorted capture, pending triage |
| `domain` | `02-Domains/` | A business rule or workflow |
| `architecture` | `03-Architecture/` | Technical structure |
| `change` | `04-Changelog/` | A dated record of a change |
| `decision` | `05-Decisions/` | An ADR |
| `resource` | `06-Resources/` | Lookup / reference material |
| `backlog` | `07-Backlog/` | Pending work — features, improvements, discrepancies, fixes |

### `status` values

| Value | Meaning |
|---|---|
| `draft` | Written but unverified against source. **Do not rely on it.** |
| `active` | Verified and current. Safe to build from. |
| `stable` | Verified and unlikely to change (conventions, settled decisions). |
| `deprecated` | Superseded. Lives in `99-Archive/`. Must carry `superseded_by:`. |

## Extra fields by type

**Changelog notes** (`type: change`) add:

```yaml
change_type: feature   # feature | fix | refactor | security | docs | chore | breaking
scope: api             # api | web | mobile | db | utils | ui | config | ci | vault
commit: 85f9af9        # short SHA, or "uncommitted"
```

**Decision notes** (`type: decision`) add:

```yaml
decision_status: accepted   # proposed | accepted | superseded
decided_on: 2026-06-07
supersedes: "[[ADR-0000-Old-Decision]]"
```

**Archived notes** add:

```yaml
superseded_by: "[[New-Note-Name]]"
archived_on: 2026-07-27
```

**Backlog item notes** (`type: backlog`, only when an item outgrows its table row) add:

```yaml
item_id: FEAT-04          # must match the row in [[Backlog]]
category: feature         # feature | improvement | discrepancy | fix
priority: P2              # P1 | P2 | P3
item_status: open         # open | next | wip | blocked | done | wontfix
```

## Rules

1. **`updated` is not optional.** A stale date makes the whole vault untrustworthy.
2. **`source` must be real.** Verify the path exists before writing it. See rule R1 in [[CLAUDE]].
3. **Quote wiki-links in YAML** — `"[[Note]]"`. Unquoted brackets are ambiguous YAML.
4. **Status honestly.** `draft` costs nothing; a wrong `active` costs a future debugging session.
