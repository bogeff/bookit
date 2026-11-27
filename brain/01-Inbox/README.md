---
title: Inbox
type: meta
status: stable
created: 2026-07-27
updated: 2026-07-27
tags: [meta, inbox, workflow]
source: []
related: ["[[CLAUDE]]", "[[Vault-Conventions]]"]
---

# 📥 Inbox

Fast capture. Drop anything here when you do not want to stop and decide where it belongs.

## What goes here

- A question to answer later — *"why does availability query bookings with `endTime lte dayEnd`?"*
- An observation while coding — *"the reminder queue has no worker"*
- A rough idea — *"could staff get their own login-less schedule link?"*
- A link, a snippet, a screenshot

## The one rule

> **The inbox is never a source of truth.**

Nothing here is verified. Never cite an inbox note when answering a question or writing code.
If a fact matters, verify it against source and move it to a real folder.

## Triage

Empty this folder at the end of every session:

```mermaid
flowchart TD
  A[Inbox item] --> B{Still relevant?}
  B -- no --> C[Delete]
  B -- yes --> D{What kind of truth?}
  D -- business rule --> E[02-Domains/]
  D -- technical structure --> F[03-Architecture/]
  D -- a change that happened --> G[04-Changelog/]
  D -- a choice with trade-offs --> H[05-Decisions/]
  D -- lookup material --> I[06-Resources/]
  D -- "something that should change" --> K["07-Backlog/ → Backlog"]
  D -- still unclear --> J[Leave, but add a note on what blocks it]
```

Add proper frontmatter on the way out — see [[Frontmatter-Template]].

## Current items

*(empty)*
