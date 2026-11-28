---
title: Customer Entity — Design
type: architecture
status: draft
created: 2026-11-27
updated: 2026-11-27
tags: [data-model, customers, migration, tenancy]
source:
  - packages/db/prisma/schema.prisma
  - apps/api/src/services/booking.service.ts
  - apps/api/src/routes/client.routes.ts
  - apps/api/src/routes/public.routes.ts
  - apps/api/src/routes/internal.routes.ts
  - packages/utils/src/phone.ts
related:
  - "[[Vertical-Records-Modules-Research]]"
  - "[[Data-Model]]"
  - "[[Multi-Tenancy]]"
  - "[[Public-Booking-Flow]]"
  - "[[Manual-Booking-and-Rescheduling]]"
---

# Customer Entity — Design

> **Status: proposed. Not built, not migrated.** The *findings* in §2 and §3 are verified against
> the source files listed in `source:` and are facts. Everything from §4 onward is a design
> proposal for review. Per [[CLAUDE]] R1, do not cite §4+ as behaviour.

**Why this exists.** [[Vertical-Records-Modules-Research]] found that Calendra has no customer
entity, and that this — not the odontogram — is the blocker for every vertical records module.
This note designs the entity, the migration, and the backfill.

**It is also independently valuable.** A customer entity is the missing CRM layer behind
repeat-customer history, no-show counts, recall reminders and marketing. It is worth building even
if the dental module is never approved.

---

## 1. Summary

| | |
|---|---|
| **New model** | `Customer`, scoped per business, keyed on normalised E.164 phone |
| **Changed model** | `Booking` gains a nullable `customerId`; keeps `customerPhone`/`customerName` as a historical snapshot |
| **Hard prerequisite** | Phone normalisation was **violated on 3 of 5 write paths** — FIX-33, **done 2026-11-27**, on `origin/dev` (§3, §7 phase 0) |
| **Migration shape** | 5 phases, each independently shippable; backfill in TypeScript, not SQL |
| **Known limitation** | One phone = one customer, so a parent booking for three children collapses into one row. The dental module needs `Patient` beneath `Customer` (§6) |
| **Unresolved** | GDPR erasure conflicts with the booking snapshot (§10) |

---

## 2. The gap, verified

`Booking` carries customer identity inline. There is **no `Customer` model, no `Patient` model,
and no `customerId` anywhere** in `packages/db/prisma/schema.prisma`:

```prisma
model Booking {
  userId        String?  @map("user_id")   // null for unregistered customers
  customerPhone String   @map("customer_phone") // E.164 — always stored
  customerName  String   @map("customer_name")
  @@index([customerPhone])
}
```

`User` exists but is the **platform-account** model — it carries `passwordHash`, `role`,
`twoFactorSecret` — and most booking customers have no account at all, which is why `userId` is
nullable.

Confirmed consequences:

- **No customer surface exists.** There is no `customers` page in the client portal
  (`apps/web/src/app/(client)/client/` holds only `business`, `config`, `dashboard`, `finance`,
  `payouts`, `schedule`, `services`, `settings`, `staff`) and no customer endpoint in the API.
- **"All appointments for this person" is not answerable** except as string equality on
  `customerPhone`.
- `internal.routes.ts:636` already searches bookings with `customerPhone: { contains: q }` — a
  substring scan over unnormalised data.
- There is nowhere to attach a tooth chart, an allergy list, a vehicle, or a balance.

---

## 3. The blocker: the E.164 invariant is not actually enforced

> **Fixed 2026-11-27 — FIX-33, `done`, on `origin/dev` as `f951b46`.** The findings below are what
> was wrong; what was built is in §7 phase 0.
> → [[2026-11-27-customer-phone-normalisation]]

[[CLAUDE]] §4 states the product rule: *"Phones are E.164 — always `+389XXXXXXXX`, normalised
before storage."* The schema comment on `customer_phone` repeats it: `// E.164 — always stored`.

**Both are false.** `normalizePhone()` from `@bookit/utils` is applied on only two of the five
sites that write `bookings.customer_phone`:

| # | Write site | Path | Normalised? |
|---|---|---|---|
| 1 | `public.routes.ts:381` | Public OTP booking | ✅ `normalizePhone()` |
| 2 | `public.routes.ts:518` | Public deposit booking | ✅ `normalizePhone()` |
| 3 | `client.routes.ts:804` | Staff manual add | ❌ **raw from request body** |
| 4 | `client.routes.ts:956` | Client appointment `PATCH` | ❌ **raw from request body** |
| 5 | `internal.routes.ts:726` | Internal appointment `PATCH` | ❌ **raw, and no zod schema at all** (IMP-35) |

Validation does not catch it either. The manual-add schema accepts any non-empty string:

```ts
const createAppointmentSchema = z.object({
  customerName: z.string().min(1).max(200),
  customerPhone: z.string().min(1),      // ← no isValidMKPhone, no transform
  …
});
```

`isValidMKPhone()` exists in `@bookit/utils` and is simply not used on these paths.

### Why this governs the whole design

The obvious backfill — *group bookings by `(businessId, customerPhone)`* — **is wrong against this
data.** `070123456`, `+38970123456` and `00389 70 123 456` are the same person and three different
group keys. Backfilling naively would create duplicate customers *and* fail to merge the real ones,
and the three unfixed write paths would keep minting new duplicates immediately afterwards.

> **Therefore the fix precedes the feature.** Normalise on write at sites 3–5 before any customer
> row is created. This is a bug worth its own backlog row regardless of whether this design is
> approved — the stated invariant is unenforced today, and SMS delivery, banned-phone checks and
> search all quietly depend on it.

**Also note `normalizePhone()`'s final branch is lossy:** anything not starting `389` or `0` is
assumed to be a bare local number and gets `+389` prepended to its digits. Fed a foreign number or
a typo it produces a confidently wrong E.164 string. The repair pass in §7 must therefore *report
before it writes*, not transform blind.

---

## 4. The model

```prisma
model Customer {
  id         String   @id @default(uuid())
  businessId String   @map("business_id")
  phone      String                           // normalised E.164 — the natural key
  name       String                           // latest known; Booking keeps the snapshot
  email      String?
  notes      String?                          // staff-facing free text
  userId     String?  @map("user_id")          // set when a platform User shares this phone
  isActive   Boolean  @default(true) @map("is_active")
  createdAt  DateTime @default(now()) @map("created_at")
  updatedAt  DateTime @updatedAt @map("updated_at")

  business Business  @relation(fields: [businessId], references: [id], onDelete: Cascade)
  user     User?     @relation(fields: [userId], references: [id])
  bookings Booking[]

  @@unique([businessId, phone])
  @@index([businessId])
  @@index([userId])
  @@map("customers")
}
```

And on `Booking`:

```prisma
customerId String?  @map("customer_id")
customer   Customer? @relation(fields: [customerId], references: [id])
@@index([customerId])
```

Conforms to [[Data-Model]] conventions: UUID primary key, `@map`/`@@map`, `isActive` soft deletion
rather than row deletion, timestamps in UTC.

---

## 5. Decisions and rationale

| Decision | Chosen | Rejected alternative | Why |
|---|---|---|---|
| **Scope** | Per business — `@@unique([businessId, phone])` | One global customer shared across businesses | A patient record at a clinic must never surface at a salon. [[Multi-Tenancy]] rule 1 makes `businessId` the boundary; a global customer would put special-category data one join from every tenant. GDPR consent is per controller, so the records must be too. |
| **Identity key** | Normalised E.164 phone | Email; or a surrogate with fuzzy matching | Phone is the only identifier Calendra reliably has — OTP is phone-based and every booking requires one. `email` is optional and absent for most. Fuzzy matching on names invents merges nobody asked for. |
| **Booking's inline fields** | **Keep** `customerPhone`/`customerName` as a snapshot | Drop them once `customerId` is set | Same principle as `serviceSnapshot`: later edits must never rewrite history, and [[Data-Model]] already records that "financial and appointment history must survive". If a customer is renamed, past bookings must still read as they were issued. |
| **`customerId` nullability** | Nullable now; `NOT NULL` only after a verified backfill | Non-null from the start | A non-null column cannot be added to a table with existing rows without a default, and there is no sensible default. Phased (§7). |
| **`Booking → Customer` cascade** | None | `onDelete: Cascade` | Bookings do not cascade anywhere else by deliberate design. A `Customer` with bookings should be undeletable. |
| **`Customer → Business` cascade** | `Cascade` | `Restrict` | Matches other business-owned rows. Note the interaction: because `Booking → Customer` has no cascade, a business that has bookings still cannot be hard-deleted — which is the intended outcome, and worth stating rather than discovering. |
| **Backfill implementation** | TypeScript, importing the real `normalizePhone()` | Hand-written SQL `regexp_replace` | Two implementations of one rule drift. Reusing the function guarantees the backfill and the API agree forever. |
| **Deletion** | `isActive` flag; no `DELETE` endpoint | Hard delete | GDPR erasure is a separate, audited path with the snapshot problem in §10 — not a REST verb. |

---

## 6. Customer is not Patient — and dental needs both

A single phone legitimately represents **several people**: a parent books for three children; a
household shares one number. With `@@unique([businessId, phone])` they collapse into one
`Customer`.

For booking that is fine, and arguably correct — the phone is the *contact*. For clinical records
it is **not**: a tooth chart belongs to a person, not to a phone.

**Recommended shape, for when the dental module is designed:**

- `Customer` = the **contact and payer**. Owns the phone, receives the SMS, pays the deposit.
- `Patient` = the **subject of care**, a child row of `Customer`, with its own name and date of
  birth. The clinical record (tooth events, allergies, treatment plans) hangs off `Patient`.
- Most customers have exactly one patient, created implicitly, so the simple case stays simple.
- `Booking` would eventually carry an optional `patientId` alongside `customerId` — *"this
  appointment is for Marko, booked on his mother's phone"*.

**Do not build `Patient` now.** Build `Customer` with this in mind, so adding `Patient` later is an
additive migration rather than a re-keying. The same split is what lets the mechanic module work:
one `Customer`, several `Vehicle` rows.

---

## 7. Migration plan — five phases

Each phase is independently shippable and independently revertible. **Do not collapse them.**

### Phase 0 — Enforce the invariant (a fix, not a feature)

> **Done 2026-11-27 — FIX-33 + IMP-35, on `origin/dev`.** What shipped differs slightly from the
> sketch this section originally carried, and the difference is worth recording.

Rather than inlining a transform at each of the three sites, the normalisation lives in **one
exported schema** beside the existing one in `apps/api/src/lib/booking-validation.ts`:

```ts
export const customerPhoneStoredSchema = z
  .string()
  .min(1)
  .transform(normalizePhone)
  .refine(isValidMKPhone, "Phone must be a valid Macedonian number");
```

Three things about that shape:

1. **Normalising is part of parsing**, so a handler physically cannot forget it — which was the
   actual failure mode, not a missing rule.
2. **The refine is load-bearing.** `normalizePhone()`'s final branch prepends `+389` to whatever
   digits it was handed, so without re-checking the *result* a foreign number becomes a
   plausible-looking Macedonian one. Checking the output is what makes those a 400.
3. **It is deliberately wider than `customerPhoneSchema`**, which stays on the two public paths
   because an OTP has to reach the number. The staff paths accept a landline: the phone rings,
   the owner writes down what the caller gives, and nothing texts a manual booking unless staff
   ask it to. Rejecting landlines there would have been a regression dressed as a fix.

Applied to `createAppointmentSchema`, `updateAppointmentSchema`, and a new
`updateInternalAppointmentSchema` — the internal handler had no schema at all, so creating one
closed **IMP-35**. That schema mirrors the client twin except `status`, left a plain string
because the handler special-cases only `"cancelled"`; narrowing it would refuse bodies the
internal edit modal already sends.

**Tests:** 16 unit tests on the schema (canonicalisation, idempotency, the five-spellings-collapse
case, landlines, and each rejection class) and 17 HTTP tests across all three write paths,
asserting on **what reaches Prisma** rather than on the response. 625/625 api tests pass, 4/4
turbo tasks, coverage 95.8% statements / 92.2% branches.

**One finding came out of it — FIX-34.** `normalizePhone()` mishandles a `00` international
prefix: it strips one zero and keeps the rest, so `0038970123456` becomes `+389038970123456`. Its
doc comment advertises `007XXXXXXXX`, which is broken the same way. Latent until now because the
only validating caller was the mobile-only public schema. The refine means these now 400 instead
of storing a wrong number, so the residue is a user-visible refusal of a documented format.

**Nothing else in this plan may ship before this phase**, or the backfill re-corrupts on contact.

### Phase 1 — Report on the existing data, write nothing

A read-only script that groups `bookings.customer_phone` by shape and prints:

- how many rows are already valid E.164 (`isValidMKPhone`),
- how many would change under `normalizePhone()`, and what they'd become,
- how many are **unsalvageable** — foreign numbers, free text, too few digits — which
  `normalizePhone()` would silently mangle (§3),
- how many `(businessId, phone)` groups exist before and after normalisation. The difference is
  exactly the number of duplicate customers the naive approach would have created.

**This output is a decision point, not a formality.** If the unsalvageable count is non-trivial,
those rows need a human rule — most likely: leave the booking's snapshot untouched, create no
customer, and flag them for staff. Decide it with the numbers in hand.

### Phase 2 — Repair the data

Normalise `bookings.customer_phone` in place, in TypeScript, skipping the rows Phase 1 classified
as unsalvageable. Idempotent — running twice is a no-op because normalising valid E.164 returns it
unchanged. Log every change so the pass is auditable.

### Phase 3 — Schema migration

`packages/db/prisma/migrations/20261127000000_add_customers/` (matching the existing
`YYYYMMDDHHMMSS_snake_case` convention; the most recent is `20261020000000_add_password_reset_tokens`):

- create `customers` with its unique and indexes,
- add `bookings.customer_id` nullable, plus its index and FK.

Purely additive. Nothing reads the column yet, so this is safe to deploy ahead of the code.

### Phase 4 — Backfill

`packages/db/prisma/backfill-customers.ts`, run via a `db:backfill:customers` script — matching the
existing standalone-script convention (`create-admin.ts`, `seed.ts`, `seed-pricing.ts`). Algorithm
in §8.

### Phase 5 — Tighten and use

Make `customerId` required in application code, add the `NOT NULL` migration **only** once a count
of `customer_id IS NULL` is zero for all salvageable rows, then build the read surfaces (§9).

---

## 8. The backfill algorithm

For each distinct `(businessId, customerPhone)` across all bookings:

| Field | Rule | Why |
|---|---|---|
| `phone` | the group key | already normalised by Phase 2 |
| `name` | **most recent** non-empty `customerName` in the group, by `startTime` | people correct their own name over time; the per-booking snapshot preserves every earlier spelling anyway |
| `createdAt` | **earliest** booking `createdAt` in the group | makes "customer since" true rather than "migrated on" |
| `userId` | the single distinct non-null `booking.userId` in the group, if there is exactly one | — |
| `email` | `null` | bookings carry no email; only `User` does. Fill from `User` when `userId` resolves |

Then set `customer_id` on every booking in the group.

**Conflict rule:** if a group contains **two or more different** non-null `userId` values, two
platform accounts have shared one phone. Do not guess — create the customer with `userId = null`,
record the group in the script's report, and leave it for a human. Silently picking one would
attach the wrong account to a clinical record later.

**Operational requirements:** batched (the `serviceSnapshot` precedent shows this database holds
years of rows), resumable — skip groups where every booking already has a `customer_id` — and
idempotent, so a half-finished run can simply be re-run. It must end by printing the count of
bookings still holding `customer_id IS NULL`, which is the gate for Phase 5.

> **Learn from `serviceSnapshot`.** [[Data-Model]] records that pre-2026-10-20 rows may store
> `price` as a string and that *"nothing is backfilled"* — the reader now parses both shapes
> forever. That is the cost of skipping a backfill. Finish this one.

---

## 9. API surface

All under `/api/v1/client`, behind `tenantGuard`, filtered on the JWT's `businessId` — never a body
or query param ([[Multi-Tenancy]] rule 1).

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/client/customers` | Paginated list; search on name and phone |
| `GET` | `/client/customers/:id` | One customer with booking history, no-show count, total spend |
| `POST` | `/client/customers` | Create directly, for a walk-in with no booking yet |
| `PATCH` | `/client/customers/:id` | Edit name, email, notes. **Phone changes need their own flow** — it is the identity key, so a change is a merge decision |
| — | *no `DELETE`* | See §10 |

Manual add (`POST /client/appointments`) should resolve-or-create the customer inside its existing
`$transaction`, so a staff-created booking never lands customer-less.

Two behaviours to preserve, not break:

- **Banned phones stay global.** `BannedPhone` is checked on the public paths against the
  normalised phone. `Customer` must not acquire its own ban flag — one list, one meaning.
- **Internal search improves for free.** `internal.routes.ts:636`'s substring scan can become a
  customer lookup once the data is normalised.

---

## 10. GDPR: the snapshot defeats erasure

This is the sharpest unresolved point in the design, and it is better to say so than to discover it
under a subject-access request.

`Customer` is the right anchor for **data export** — one row, one join to bookings, done.

**Erasure is not solved.** The design deliberately keeps `customerPhone`/`customerName` on every
`Booking` so history survives service and customer edits (§5). That snapshot *is* personal data. So
deleting the `Customer` row leaves the person's name and phone copied across every booking they
ever made, and erasure would be incomplete.

Three options, none free:

1. **Anonymise the snapshot on erasure** — overwrite `customerName`/`customerPhone` with a tombstone
   (`"[erased]"`). History keeps its shape; the audit trail loses the name. Probably correct, and it
   means the snapshot fields must become nullable or accept a sentinel.
2. **Keep the snapshot, rely on a retention policy** — argue the booking record is retained under a
   legal obligation. Needs the retention period that [[Vertical-Records-Modules-Research]] could not
   establish, and a lawyer.
3. **Drop the snapshot, accept rewritten history** — cheapest to implement, and it breaks the rule
   the rest of the schema is built on. Not recommended.

**Recommendation: option 1**, decided explicitly and written as an ADR, because it changes column
nullability and therefore the schema. This lands squarely on the existing
[[Impersonation-Ghost-Mode]] question too — see DISC-22 in [[Vertical-Records-Modules-Research]].

> **Settled 2026-11-28 by [[ADR-0011-Erasure-Is-Anonymisation-In-Place]]** — accepted, so
> **FEAT-34 is unblocked**. It takes option 1 and widens it: mapping the stores showed the booking snapshot is
> the **smallest** of six places customer personal data lands, and the typed columns were never the
> hard part — `NotificationLog.payload`, `AuditLog.metadata` and `Booking.notes` are. The ADR's
> mechanism is a declared personal-data registry that erasure and export both iterate, so the list
> cannot decay with the next feature. Two things it settles that this section did not raise:
> `Booking.notes` must be cleared too, and `BannedPhone`/`BannedEmail` must **survive** erasure,
> or being forgotten becomes a route to being unbanned. **FEAT-34 stays blocked until it is
> accepted**, and **FIX-37** is a prerequisite.

---

## 11. Tests

Per [[Testing-Standards]] — 80% line and branch coverage, Vitest, co-located `.test.ts`, Prisma
mocked with `vi.hoisted()`:

- **Phase 0:** one test per write path asserting `070…` → `+38970…`, and that an invalid phone is
  rejected with `VALIDATION_ERROR`.
- **Backfill:** name picked is the most recent; `createdAt` is the earliest; a group with two
  distinct `userId`s yields `userId = null` **and** a report entry; a second run changes nothing.
- **Tenancy:** a customer list request never returns another business's rows; `GET
  /client/customers/:id` with a foreign id returns 404, not 403 — matching the existing pattern of
  verifying foreign IDs rather than trusting them.
- **HTTP integration tests** alongside the existing `apps/api/src/integration/` suites.

---

## 12. Sequencing — read before scheduling this

- **Production's database has been unreachable since 2026-11-17** and the Neon allowance resets
  **2026-12-01**. Phases 2–4 all touch production data and **cannot run or be verified until it is
  back.**
- **There is already one unapplied migration in the queue** —
  `20261020000000_add_password_reset_tokens`, written and verified but never run against any
  database, and CI does not run `prisma migrate deploy`. This design adds a second. **Apply them in
  order, deliberately**, not as a side effect of the next release.
- **IMP-32 (no SMS provider) still blocks launch** — no customer can finish an OTP booking today.
  Phase 0 is small and improves SMS reliability, so it can ride along with that work. Phases 1–5
  should not jump the launch-blocking queue.

**A reasonable split:** Phase 0 now, as a fix, with the launch work. Phases 1–5 after
2026-12-01 and after the module direction is approved.

---

## 13. Open questions

1. **Unsalvageable phones** — what happens to bookings whose phone cannot be normalised? Phase 1
   produces the count that makes this answerable.
2. **Erasure** — option 1, 2 or 3 in §10? This one gates the schema.
3. **Phone change** — when a customer's number changes, is that an edit or a merge? A merge needs
   a path for moving bookings between customers, which this design does not yet include.
4. **Is `name` one field or two?** `StaffMember` and `User` both use `firstName`/`lastName`;
   `Booking.customerName` is a single string. Splitting it means parsing existing names, which is
   lossy. Recommendation: keep one `name` field, and revisit only if the dental module needs
   structured names for documents.
5. **Does the client portal get a Customers page in the same change**, or does the entity land
   headless first? Headless-first is safer and lets the backfill be verified before anyone relies
   on the UI.

## 14. Proposed backlog rows

**Added to [[Backlog]] on 2026-11-27**, in the 🧩 *shared records spine* epic. The rows there are
authoritative; this table is a map into them (rule R3).

| ID | Title | Pri | Maps to |
|---|---|---|---|
| **FIX-33** | **`customerPhone` not normalised on 3 of 5 write paths** — breaks the stated E.164 invariant; includes the missing zod schema on `internal.routes.ts` (IMP-35) | **P1** | §3, §7 phase 0 |
| FEAT-34 | **Customer schema and migration** — `customers` table, `bookings.customer_id` nullable | P2 | §4, §7 phase 3 |
| FEAT-35 | **Phone data repair** — report pass, then normalise `bookings.customer_phone` in place | P2 | §7 phases 1–2 |
| FEAT-36 | **Customer backfill** — group, create, link, report; batched and idempotent | P2 | §8 |
| FEAT-37 | **Customer API and portal page** — list, detail with history, edit | P3 | §9 |
| DISC-23 | **GDPR erasure vs booking snapshot** — erasing a customer leaves their name and phone on every booking | P2 | §10 |

**FIX-33 gates FEAT-34, and DISC-23 gates it too** — the erasure decision changes column
nullability, so it must be settled before the migration is written, not after.

## Gaps

- §10 erasure is undecided and blocks the final schema.
- Merge/split of customers is out of scope and will be needed.
- `Patient` (§6) is deliberately deferred; the dental module cannot ship without it.
- Phase 1's numbers do not exist yet, so the true duplicate count is unknown.

## Related

[[Vertical-Records-Modules-Research]] · [[Data-Model]] · [[Multi-Tenancy]] ·
[[Public-Booking-Flow]] · [[Manual-Booking-and-Rescheduling]] · [[Testing-Standards]] ·
[[Impersonation-Ghost-Mode]] · [[Backlog]]
