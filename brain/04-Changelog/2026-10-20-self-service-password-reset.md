---
title: Self-service password reset
type: change
status: active
created: 2026-10-20
updated: 2026-10-20
change_type: feature
scope: api
commit: 45a41fb
tags: [auth, security, email, db, migration, testing]
source:
  - apps/api/src/services/password-reset.service.ts
  - apps/api/src/routes/auth.routes.ts
  - packages/db/prisma/schema.prisma
  - apps/web/src/app/(public)/reset-password/ResetPasswordForm.tsx
related:
  - "[[Authentication-and-2FA]]"
  - "[[Security-Controls]]"
  - "[[Testing-Standards]]"
  - "[[API-Surface]]"
  - "[[Data-Model]]"
---

# Self-service password reset

**Type:** feature · **Scope:** api · **Commit:** `45a41fb` · **Date:** 2026-10-20

Closes **FIX-16**. Closes **FIX-14** for `@bookit/ui`.

## What changed

Calendra has a password reset flow for the first time.

Two endpoints, a table, a web page, and the proxy routes that were missing:

| | |
|---|---|
| `POST /api/v1/auth/forgot-password` | Always `200` with the same body. Emails a link only when the address is real. |
| `POST /api/v1/auth/reset-password` | Consumes the token, rewrites the hash, revokes every live refresh token. |
| `PasswordResetToken` | New table. Stores the **SHA-256** of the token, never the token. |
| `/reset-password?token=…` | Where the email link lands. |
| `/api/auth/forgot-password`, `/api/auth/reset-password` | The Next.js proxy routes that never existed. |

## Why

**Nobody could reset their own password.** The login modal has posted to
`/api/auth/forgot-password` since the redesign. No such route existed under
`apps/web/src/app/api/auth/`, and the API had no forgot- or reset-password handler
for end users at all — only the admin-triggered
`POST /internal/users/:id/reset-password`. Every request 404'd and the user saw the
generic error. The only recovery path was to ask an internal admin.

This pre-dates the redesign; the modal inherited a call that had never had a server.

### Design decisions worth keeping

**The request step is deliberately uninformative.** It reports success whether or not
the address is registered. Saying "no account with that email" would turn the
endpoint into a membership oracle — anyone could enumerate who has a Calendra
account. The only observable difference is whether an email arrives.

**The reset step is deliberately specific.** `RESET_TOKEN_EXPIRED`,
`RESET_TOKEN_USED` and `RESET_TOKEN_INVALID` are distinct. Whoever holds a token
already knows the account exists, so there is nothing left to protect, and the
difference decides whether the user requests a new link or simply retries. The page
reflects this: a dead link **replaces** the form rather than showing an error above
it, because another attempt cannot help.

**Only the hash is stored.** The raw token exists in the email and nowhere else, so
a leaked `password_reset_tokens` row yields nothing replayable. Same pattern as
`TrustedDevice`.

**Requesting a new link kills the old one.** Otherwise a reset email forwarded or
leaked earlier stays live for its full hour after the user has already re-requested.

**The consume is race-safe.** Marking used is a conditional `updateMany` on
`{ id, usedAt: null }` inside the transaction; a count of zero throws. Two requests
arriving together both read an unused row, but only one can write a password.

**A reset revokes every refresh token.** A password reset is the standard response to
a suspected compromise; leaving the attacker's session alive would defeat it.

**`/reset-password` had to join the middleware's public paths.** The visitor arrives
from an email and is by definition signed out — the first live test bounced straight
to `/?login=1&next=/reset-password`.

### `WEB_BASE_URL` and why it falls back to `CORS_ORIGIN`

The email needs an absolute URL and the API had no notion of its own web origin.
`webBaseUrl()` prefers `WEB_BASE_URL` and otherwise takes the first entry of
`CORS_ORIGIN` — already the list of web origins this API trusts. An environment
correctly configured for CORS needs no new variable, and one that is not cannot
accidentally mail a link to an origin the API would refuse.

## Files touched

- `packages/db/prisma/schema.prisma` — `PasswordResetToken` + the `User` relation
- `packages/db/prisma/migrations/20261020000000_add_password_reset_tokens/migration.sql` — **hand-written**, verified against `prisma migrate diff --from-empty`
- `apps/api/src/services/password-reset.service.ts` — **new**
- `apps/api/src/services/email.service.ts` — `sendPasswordResetEmail()` + an `escapeHtml()` helper
- `apps/api/src/lib/cors.ts` — `webBaseUrl()`
- `apps/api/src/middleware/rate-limit.middleware.ts` — `forgotPasswordLimiter` (5/h per IP+email), `resetPasswordLimiter` (10/15min per IP)
- `apps/api/src/routes/auth.routes.ts` — the two endpoints
- `apps/web/src/app/api/auth/{forgot,reset}-password/route.ts` — **new** proxies
- `apps/web/src/app/(public)/reset-password/` — **new** page
- `apps/web/src/middleware.ts` — `/reset-password` is public
- `apps/web/src/contexts/LanguageContext.tsx` — 10 keys × mk/en/sq
- `packages/ui/tsconfig.json` — FIX-14

## FIX-14, and what is still blocking the lint gate

`packages/ui/tsconfig.json` inherited `lib: ["ES2022"]` from the base config and never
added `DOM`, so `document`, `HTMLElement` and `KeyboardEvent` were unresolved — 16
errors. Adding `DOM` and `DOM.Iterable` clears all of them.

While confirming that `lint` could now join the CI and pre-push gates, `@bookit/api`
turned out to have **21 `tsc --noEmit` errors of its own** — not previously
catalogued. 19 are cleared here:

- an untyped `generateSlots` test stub, whose `() => []` made the return `never[]` and
  the argument tuple empty (15 errors)
- `req.params.id` typed `string | string[]` in the internal appointments PATCH, which
  was also poisoning a `findUnique`'s `include` inference and producing a bogus
  "`business` does not exist" error (4 errors)

**Two remain**, both `customSlots` in `client.routes.ts`. See the new **FIX-21**:
they need the Prisma `Json?` null semantics verified against a database before the
runtime behaviour is touched, and the only database reachable from here is
production. **`lint` cannot join the gates until FIX-21 is resolved.**

## Impact

**Customers, business owners and staff can recover their own accounts.** Previously
they could not.

> ⚠️ **The migration has NOT been applied.** Every local `.env` points at the
> production database (**FIX-20**), so running `prisma migrate dev` here would have
> hit production. The SQL is written and verified against Prisma's own generated
> DDL, but `password_reset_tokens` does not exist in any database yet. **The two
> endpoints will fail until it is applied.** Apply it with
> `pnpm db:migrate:deploy` against the intended database, or let the container's
> boot migration do it — and resolve FIX-20 first.

Session revocation on reset means a user who resets is signed out everywhere, which
is intended but worth mentioning in support copy.

## Docs updated

- [[Authentication-and-2FA]] — the reset flow, the enumeration decision, session revocation
- [[API-Surface]] — the two endpoints
- [[Data-Model]] — `PasswordResetToken`
- [[Security-Controls]] — the two new rate limits
- [[Environment-Variables]] — `WEB_BASE_URL`
- [[Backlog]] — FIX-16 struck; FIX-14 struck for `@bookit/ui`; **FIX-21 added**

## Verification

- 16 service tests: the enumeration guard, hash-not-token storage, outstanding-token
  invalidation, TTL, each rejection reason, refresh-token revocation, and the race
  on a single token.
- 12 page tests: both dead-link paths, client-side validation running before the
  request so a mistyped confirmation never burns the single-use token, each API
  error code, and the network failure.
- 5 `webBaseUrl` tests.
- **Checked live** against the running dev server: `/reset-password?token=…` renders
  the form and `/reset-password` renders the dead-link state, both in Macedonian.
  This is how the middleware redirect was caught.
- Full `pnpm turbo run test` green — 448 API, 299 web at the time of this commit.

## Related

[[Authentication-and-2FA]] · [[Security-Controls]] · [[API-Surface]] · [[Changelog-Index]]
