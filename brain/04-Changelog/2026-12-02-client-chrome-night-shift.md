---
title: The client portal's chrome joins the Night Shift, and the style fork is deleted
type: change
status: active
created: 2026-12-02
updated: 2026-12-02
change_type: refactor
scope: web
commit: "—"
tags: [web, design, tokens, night-shift, navigation, client-portal]
source:
  - apps/web/src/components/Sidebar.tsx
  - apps/web/src/components/Header.tsx
  - apps/web/src/lib/portal-nav.ts
related:
  - "[[Theming-and-Design-Tokens]]"
  - "[[ADR-0007-Shared-Portal-Chrome]]"
  - "[[Design-Handoff-Admin-Surfaces]]"
  - "[[Backlog]]"
---

# The client portal's chrome joins the Night Shift, and the style fork is deleted

**Type:** refactor · **Scope:** web · **Commit:** `—` · **Date:** 2026-12-02

## What changed

`Sidebar` and `Header` each carried two sets of classes behind `const ns = portal === 'internal'`:
the Night Shift tokens with the 700/900/1100 breakpoints, and an untouched `gray-*` branch on
Tailwind's `lg` that the client portal and `/profile` still used. **Both flags and both branches
are gone** — IMP-31, which ADR-0007 said to do in the change that moves the client across.

The two components lost 137 lines between them while gaining the client account card.

| | Before | After |
|---|---|---|
| Shell | `bg-white border-gray-200` | `ns-root bg-surface-lo border-line/[.07]` |
| Rail | `lg:w-16` (1024px) | `min-[900px]:w-[76px]` |
| Active item | `bg-red-50 text-[#E80819]` | `ns-nav-bar` — the glowing red bar |
| Sub-items | `<SubDot />` bullets | Indented under a left rule |
| Language | Flag buttons in the sidebar footer | The header's MK/EN/SQ pill |
| Breadcrumb | None | `Calendra / {group} / {page}` |
| Search | None | The ⌘K row, once a palette is wired |

## The client page map

`portal-nav.ts` gained `CLIENT_PAGES`, `CLIENT_GROUPS` and `clientBreadcrumb()`, alongside the
internal ones, plus a `portalBreadcrumb(portal, …)` that picks between them. The client tree is
two levels deep, so a crumb is group-then-page.

**The routes already matched the designs.** The comps group the sidebar exactly as the live nav
does — My business, Schedule, Finance, Configuration — because the designers worked from the
running portal rather than from a wish-list. Nothing had to move.

Five invariant tests guard the tree: no duplicate hrefs, everything under `/client`, every
collapsed group navigating to one of its own pages, every page covered by one of its group's
prefixes, and a non-empty English fallback on each.

## The account card

The pre-redesign client header put the **business logo where the Calendra mark belongs** and
shrank Calendra to a secondary lockup beside it. The designs give Calendra the mark back and the
business a card beneath it — mark or initials, name, role — which is also where the role label
finally appears in the client portal. Initials are derived from the first two words of the name,
so a business with no logo still reads as itself.

## What is still keyed on `portal`

Three things, and each is a real difference rather than a leftover fork: the client account card,
the internal badge counts (`/dashboard` and `/payouts` are only fetched for the internal portal),
and the internal user card at the foot of its sidebar.

That last one **is** a design divergence: the comps move the user card into the header for both
portals. Doing that to the internal portal is FEAT-25's to land, not this change's, so the client
keeps its header avatar and the internal portal keeps its sidebar card. → FEAT-67.

## Tests

`@bookit/web` **419 → 446** (+27), 23 files. The two `describe` blocks named *"keeps its
pre-redesign look"* — 8 tests pinning the branch that was deleted — were replaced by blocks
asserting the new treatment, which is what IMP-31 asked for: the flag, the branch **and its
tests** go together.

Nothing else moved: no route joined `THEMED_PREFIXES`, so `/client` is still unthemed and the
tokens render their light values. The prefixes land with the pages.

## Not done here

The ⌘K palette is still internal-only — it reads `INTERNAL_PAGES` and searches businesses, which
a client cannot do. The client sidebar therefore renders no search row until a palette is passed
to it. The client pages themselves are untouched.
