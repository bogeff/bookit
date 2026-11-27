---
title: The seed carries no passwords
type: change
status: active
created: 2026-10-20
updated: 2026-10-20
change_type: security
scope: db
commit: 19868f2
tags: [security, db, seed, credentials, environments]
source:
  - packages/db/prisma/seed.ts
  - packages/db/prisma/create-admin.ts
  - .env.example
related:
  - "[[Security-Controls]]"
  - "[[Environment-Setup-Runbook]]"
  - "[[Roles-and-Permissions]]"
  - "[[Backlog]]"
---

# The seed carries no passwords

**Type:** security · **Scope:** db · **Commit:** `19868f2` · **Date:** 2026-10-20

Closes **FIX-19**. Adds a second guard against the accident behind **FIX-18**/**FIX-20**.

## What changed

`packages/db/prisma/seed.ts` no longer contains a single password. It read nine
`hash("…")` literals before this change — the `internalAdmin` among
them — on a fixture that seeds the internet-facing dev branch. Anyone who had
read the repo could sign in to dev as `internalAdmin`.

Three required environment variables replace them:

| | |
|---|---|
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` | The platform `internalAdmin`. Its own credentials, because this is a login someone actually uses. |
| `SEED_PASSWORD` | Shared by every remaining fixture account — `manager@`, the five salon owners, the receptionist. |

The seed throws if any of the three is unset. It does not fall back to a
default: a fixture that still works without them would just re-plant a known
password the first time someone forgets.

## The guard is on the host, not NODE_ENV

The first version of this change refused only when `NODE_ENV === "production"`.
That is the wrong check, and **FIX-20** is why: every local `.env` in this repo
points at `ep-snowy-mountain-alu4crso`, which is the *production* endpoint, and
a local run has `NODE_ENV=development`. The dangerous case sails straight
through a mode check.

So the refusal is on the target instead. `seed.ts` parses `DATABASE_URL`, and
anything whose hostname is not `localhost`, `127.0.0.1` or `::1` is rejected by
name unless `SEED_ALLOW_REMOTE=yes` is set explicitly. This matters because
`upsertUser()` matches on email **or** phone and then `UPDATE`s — a stray run
does not fail on a conflict, it quietly rewrites the password of whatever
account already holds that email or phone.

`NODE_ENV=production` is still refused as well. Two cheap guards, since the
expensive outcome is overwriting a real admin's credentials.

## New: a provisioning script that is safe to point at production

`packages/db/prisma/create-admin.ts`, which is what should be used instead of
the seed when the target is real:

```bash
ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='…' CONFIRM=yes \
  pnpm --filter @bookit/db exec ts-node prisma/create-admin.ts
```

It touches exactly one row, carries no credentials of its own, prints the
redacted target and the action it is about to take, and writes nothing until
`CONFIRM=yes` — so the default invocation is a dry run.

It **updates** an existing `internalAdmin` rather than deleting it. `users` is
referenced by `audit_logs` (as both actor and target), `bookings` and `reviews`;
deleting the row would either fail on those constraints or orphan the history
that exists precisely so admin actions stay attributable. Re-pointing the row
retires the old credential, which was the actual goal.

## Still open

- **FIX-20 is not fixed by this.** Local `.env` files still point at
  production. The seed now refuses that target, but `create-admin.ts`,
  `migrate dev` and `db push` will go wherever `DATABASE_URL` says.
- ~~**The production `internalAdmin` was not changed.**~~ **Resolved the same
  day — and it was the bad case.** The dry run of `create-admin.ts` found
  `admin@bookit.mk` on the production branch, created `2026-04-12T16:28:54Z`,
  four minutes after the Neon project itself. Production was seeded by hand at
  setup, so **the password committed to this repo was a live production
  `internalAdmin` login from 2026-04-12 to 2026-10-20** — about six months.
  FIX-23 was raised expecting the opposite (no admin at all, since CI has never
  run the seed); the seeding predates CI. Row
  `2426fbe2-c10b-4dc0-8406-e8700513d42e` is now re-pointed to the owner's
  address with a freshly generated password. `admin@bookit.mk` survives only on
  the dev branch, until that is re-seeded. → FIX-23 (done).
- Refresh tokens are not revoked when `create-admin.ts` re-points a row, so a
  session opened under the old credential survives until its refresh token
  expires. Acceptable for a pre-launch platform with one admin; worth revoking
  if the account is ever genuinely compromised.
