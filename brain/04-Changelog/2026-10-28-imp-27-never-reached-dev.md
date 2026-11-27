---
title: The IMP-27 fix had never been on dev, and it blocked a push eight days later
type: change
status: active
created: 2026-10-28
updated: 2026-10-28
change_type: fix
scope: ci
commit: 0c64344
tags: [testing, ci, vitest, pre-push, git, drift]
source:
  - apps/web/vitest.config.ts
  - packages/ui/vitest.config.ts
related:
  - "[[Testing-Standards]]"
  - "[[2026-10-20-jsdom-tests-load-flake]]"
  - "[[Deployment-Pipeline]]"
  - "[[Backlog]]"
---

# The IMP-27 fix had never been on dev, and it blocked a push eight days later

**Type:** fix · **Scope:** ci · **Commit:** `0c64344` · **Date:** 2026-10-28

Re-closes **IMP-27**, which [[2026-10-20-jsdom-tests-load-flake]] had closed on paper. Opens
**IMP-36**.

## What happened

Pushing the DISC-18 work (`1bc5c72`) to `dev` was refused by the pre-push hook. Not an assertion
failure — 15 of 21 `@bookit/web` test files ran and all 227 of their tests passed, while 6 files
never started:

```
Error: [vitest-pool]: Failed to start forks worker for test files …
Caused by: Error: [vitest-pool-runner]: Timeout waiting for worker to respond
```

That is IMP-27 verbatim, the flake [[Testing-Standards]] documents a fix for — `pool: "threads"`,
`maxWorkers: 2`, `testTimeout: 20000` in both jsdom configs. **The code on `dev` had none of
them.** `apps/web/vitest.config.ts` still carried the bare blank line where those nine lines
belong.

The fix had been written, and committed, on 2026-10-20 as `46a95fe`. It was simply never on this
branch:

```
git merge-base --is-ancestor 46a95fe dev   →  NO
git branch --contains 46a95fe              →  claude/trusting-blackwell-303672
git log --oneline -1 46a95fe^              →  a397f32
```

A side branch parented at `a397f32`, never merged. `git log -- apps/web/vitest.config.ts` on
`dev` does not list `46a95fe` at all.

## The fix

`git cherry-pick 46a95fe` onto `dev` → `0c64344`. It auto-merged; the original message, author and
date are preserved, so the provenance of the reasoning survives alongside the recovery.

The same hook run then passed: **21/21 web files, 411 tests, 1,232 across the four packages, all 7
turbo tasks green in 2m23s** — against 4m13s to fail. `ca1acee..0c64344 dev -> dev`.

## Why it went unnoticed for eight days

The changelog note was **honest**: its header read ``**Commit:** `46a95fe` (local, not pushed)``.
Three things then buried it.

| | What it said | What was true |
|---|---|---|
| [[2026-10-20-jsdom-tests-load-flake]] | `46a95fe` (local, not pushed) | correct, and ignored |
| [[Changelog-Index]] row | `46a95fe`, no caveat | the commit was not reachable from `dev` |
| [[Backlog]] IMP-27 | `P1 \| done` — "2026-10-20: fixed" | fixed on a branch nobody merged |

"Local, not pushed" also understates it. Unpushed work on `dev` still protects the next `dev`
push; work on a side branch protects nothing. Nobody re-read the honest note, because the two
places people actually scan — the index and the backlog — both said done.

**The lesson is narrow and mechanical:** a vault row saying *done* is a claim about a branch, and
only `git merge-base --is-ancestor <commit> dev` settles it. Where a changelog note has to write
"not pushed" or "local", that is not a footnote — the item is **not** done, and its backlog row
should say so.

## The rest of the orphans

If one commit could be stranded, others could. Every branch was checked against `dev`:

| Branch | Commits not in `dev` | Verdict |
|---|---|---|
| `claude/trusting-blackwell-303672` | `46a95fe` (IMP-27) | **genuinely lost** — recovered here |
| `claude/wizardly-chaplygin-03c037` | `2128c00` subscription-models CRUD | **superseded** — `dev`'s page has 7 `fetch(` calls and the router has 12 `subscription-models` references; `dev` is far ahead of the commit |
| `claude/stoic-sutherland-d0339b` | `fc4e509`, `0c9736e`, `ff23bbc` build fixes | **moot** — `perMonth` appears 3 times in `LanguageContext.tsx`, one per locale, and `next build` is green |

So one of five stranded commits mattered. The other four are noise that looks exactly like pending
work — which is IMP-36.

## Risk

The cherry-pick is config-only, 14 lines, and its own message records three consecutive green
`test build --force` runs when it was written. It was re-verified here on today's `dev` through a
full hook run including `next build` — worth doing deliberately, because `85fcf8c` ("remove
invalid singleFork from vitest configs — broke Next.js build") is the precedent for pool settings
in these two files breaking the Next build rather than the tests.

`46a95fe` and `0c64344` now carry identical trees for those two files. If that side branch is ever
merged, the cherry-pick will collapse to nothing rather than conflict.

## Related

[[Testing-Standards]] · [[2026-10-20-jsdom-tests-load-flake]] ·
[[2026-10-27-internal-reschedule-conflict-check]] · [[Deployment-Pipeline]] · [[Backlog]]
