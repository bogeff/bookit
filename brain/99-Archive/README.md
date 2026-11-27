---
title: Archive
type: meta
status: stable
created: 2026-07-27
updated: 2026-07-27
tags: [meta, archive]
source: []
related: ["[[CLAUDE]]", "[[Vault-Conventions]]"]
---

# 🗄️ Archive

Superseded notes. Kept because **how our understanding changed is itself information**
([[CLAUDE]] rule R8: never delete, archive).

## The rule

> **Nothing here is current. Never cite an archived note as fact.**

If you land here from a search result, follow the `superseded_by:` link forward.

## How to archive a note

1. Move the file into `99-Archive/`.
2. Set `status: deprecated`.
3. Add the pointer fields:

```yaml
status: deprecated
superseded_by: "[[New-Note-Name]]"
archived_on: 2026-07-27
```

4. Add a banner at the top of the body:

```markdown
> ⚠️ **Archived 2026-07-27.** Superseded by [[New-Note-Name]].
> Kept for historical context — do not rely on it.
```

5. Update any note still linking here to point at the replacement instead.
6. Log the archival in `04-Changelog/`. → [[Change-Logging-Protocol]]

## When to archive vs edit

| Situation | Action |
|---|---|
| A fact in the note changed | **Edit** the note, bump `updated:` |
| The note's whole premise no longer applies | **Archive** it |
| The note was split into several | **Archive** the original, link to all successors |
| The feature it documents was removed | **Archive** — the history of a removed feature is still useful |
| The note was simply wrong and misleading | **Delete** it, and log why in the changelog |

Editing is almost always the right answer. Archive when the *shape* of the truth changed, not
just a detail.

## Contents

*(empty — nothing archived yet)*
