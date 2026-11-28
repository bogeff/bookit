---
title: ADR-0011 — Erasure is anonymisation in place, driven by a personal-data registry
type: decision
status: active
decision_status: accepted
decided_on: 2026-11-28
created: 2026-11-28
updated: 2026-11-28
tags: [adr, gdpr, privacy, customers, data-model]
source:
  - packages/db/prisma/schema.prisma
  - apps/api/src/services/notification.service.ts
  - apps/api/src/services/otp.service.ts
  - apps/api/src/routes/client.routes.ts
related:
  - "[[Customer-Entity-Design]]"
  - "[[Vertical-Records-Modules-Research]]"
  - "[[Multi-Tenancy]]"
  - "[[Audit-Logging]]"
  - "[[Security-Controls]]"
  - "[[Backlog]]"
---

# ADR-0011 — Erasure is anonymisation in place, driven by a personal-data registry

**Status:** accepted · **Decided:** 2026-11-28 · Settles **DISC-23**

> **Accepted by the owner on 2026-11-28.** Two caveats that acceptance does not remove.
> **Nothing here is built** — this is the decision, not the implementation (FEAT-34 onward).
> And **the retention periods in §Consequences still need a lawyer**: accepting this ADR settles
> *how* Calendra erases, not *how long* it must keep clinical records first. The
> `retain_with_reason` treatment in decision 8 is the hook for those periods and does not require
> them to exist yet.

## Context

**Calendra has no erasure path and no export path.** A grep for `gdpr`, `erasure`, `anonymi`,
`export-data` across `apps/api/src` returns nothing. Today a subject-access or erasure request
could only be answered by hand, against a schema nobody has mapped for the purpose.

This has to be settled before [[Customer-Entity-Design]] is built, because the answer decides
column nullability — and well before the dental module, where the data becomes GDPR **Article 9**
special-category material.

[[Backlog]] DISC-23 framed the problem as *"erasing a customer leaves their name and phone on
every booking"*, because the design deliberately keeps `customerName`/`customerPhone` on each
`Booking` as a historical snapshot. That is true. **It is also the smallest part of the problem.**
Reading the schema alongside the write paths turns up **six** stores of customer personal data:

| Store | Columns | Shape | Notes |
|---|---|---|---|
| `Booking` | `customerName`, `customerPhone` | typed, **non-null**, phone indexed | The snapshot DISC-23 names. Easy to overwrite |
| `Booking` | `notes` | **free text** | Staff type whatever they like. Unbounded |
| `NotificationLog` | `recipient` (indexed), `payload` Json | rendered message **plus** `vars` | **The worst of them** — see below |
| `AuditLog` | `metadata` Json | unschematised | `client.routes.ts:828` writes `{ customerName, customerPhone }`; `:1006` writes `customerName` |
| `OtpCode` | `phone` (indexed) | typed | Retained after use; only a `used` flag, no sweep |
| `BannedPhone` / `BannedEmail` | `phone` / `email` | typed | **Must survive erasure** — see §Decision 7 |

`NotificationLog` is the hard one. `notification.service.ts:100-108` writes a row for **every
send attempt**, successful or not, holding `recipient` (the E.164 phone, indexed) and
`payload: { message, vars }` — the fully rendered message body *and* the structured variables that
produced it. So every message Calendra has ever sent to a customer leaves a complete copy, keyed
on their phone number.

That is also a live security problem, raised separately as **FIX-37**: `otp.service.ts:31`
bcrypt-hashes the OTP into `OtpCode.codeHash`, and `:39` then hands the **plaintext** code to
`sendSms`, which writes it into `payload`. The same credential is hashed in one table and stored
in clear in another. `BOOKING_CONFIRMED` embeds `{{bookingToken}}` — the customer's self-cancel
credential — the same way. FIX-37 is a prerequisite here, not a footnote: there is no point
designing erasure around a table that should not hold these values at all.

The pattern across all six: **the typed columns are easy and the free-form ones are the problem.**
`payload`, `metadata` and `notes` are unschematised, so nothing can enumerate what they contain.

## Decision

**Erasure is anonymisation in place, applied per store, driven by a declared registry.**

1. **Anonymise, do not delete** — except where a row has no purpose without the identifier, in
   which case delete it. Appointment and financial history must survive an erasure, which is the
   same reason [[Data-Model]] gives for bookings not cascading.
2. **`Customer` is the anchor.** It carries `erasedAt`; its identifying columns are overwritten.
   The row survives so every `Booking.customerId` keeps referential integrity.
3. **`Booking` keeps its row.** `customerName` and `customerPhone` are overwritten with a
   tombstone and `notes` is cleared. **This is the schema consequence DISC-23 was pointing at:
   `customerPhone` must become nullable, or accept a documented sentinel.** Clearing `notes` is
   new and non-negotiable — it is free text with no bound on what a staff member put in it.
4. **`NotificationLog` rows for that recipient are deleted, not redacted.** A delivery audit is
   time-limited by nature, and `payload` cannot be partially redacted — the message body *is* the
   personal data. Independently of erasure, **`payload` should stop being stored** (FIX-37); once
   it is gone, the remaining row is a template key, a status and a timestamp, and only `recipient`
   needs clearing.
5. **`AuditLog` rows survive; the PII keys are stripped from `metadata`.** The audit trail's
   integrity outranks the convenience of having a name in it. **Going forward, no personal data
   may be written into audit metadata at all** — reference the entity id and let the reader join.
   The two call sites above are to be fixed regardless of erasure.
6. **`OtpCode` rows for that phone are deleted.** They are transient by design and should have a
   TTL sweep anyway, which nothing currently does.
7. **`BannedPhone` and `BannedEmail` survive erasure.** They rest on a different lawful basis, and
   **erasure must never become a ban-evasion route** — a banned customer who asks to be forgotten
   must not thereby be unbanned. This belongs in the privacy notice explicitly, not only in code.
8. **A personal-data registry is the mechanism.** One declared list of
   `(model, column, treatment)` that the erasure and export routines both iterate — `treatment`
   being `tombstone`, `clear`, `delete_row` or `retain_with_reason`. **A test fails when a schema
   column that looks like personal data has no registry entry.** Without this, the table above is
   accurate today and decays with the next feature; the registry is what makes erasure a property
   of the system rather than a snapshot of one afternoon's grep.
9. **Personal data belongs in typed columns, never in free-form JSON or free text.** This is the
   standing rule the three hard cases argue for, and it is what keeps the registry enumerable.

## Consequences

- **A migration on the busiest table.** `bookings.customer_phone` becomes nullable (or
  sentinel-bearing). Every query assuming it is present needs auditing — and `@@index([customerPhone])`
  keeps working but starts holding tombstones.
- **FEAT-34 is unblocked** once this is accepted; it was `blocked — needs DISC-23`.
- **Export is the easy half and falls out for free.** The same registry, read instead of written,
  answers a subject-access request.
- **Erasure must itself be audited without re-recording the identity.** Log that customer `<uuid>`
  was erased, when, and by whom — never what their name was. An erasure that writes the erased
  name into the audit log defeats itself, which is the trap decision 5 exists to stop.
- **The dental module inherits this.** Clinical rows (FEAT-41 → FEAT-48) join the registry as they
  are built, and attachments on R2 need an object-deletion step the registry must also cover —
  object storage is outside the database and will be forgotten otherwise.
- **[[Impersonation-Ghost-Mode]] interacts** (DISC-22). An operator viewing a record is a
  processing activity; for Article 9 data, *who looked* is itself a record.
- **Retention is still unanswered and is not ours to answer.** [[Vertical-Records-Modules-Research]]
  §6 could not establish medical-record retention periods for North Macedonia. Decision 7's
  "retain with reason" treatment is the hook for them once a lawyer supplies the periods — the
  registry does not require the answer in order to be built.
- **It is slower to build than deleting rows**, and that is the accepted cost.

## Alternatives considered

1. **Delete the `Booking` rows outright.** Simplest to implement and to explain. **Rejected:** it
   destroys appointment and financial history, breaks aggregate reporting retrospectively, and
   contradicts the soft-deletion convention the whole schema is built on.
2. **Keep the snapshot and rely on a retention policy.** Argue the booking record is retained under
   a legal obligation and let it age out. **Rejected for now:** no retention period has been
   established, and it does not actually answer an erasure request in the meantime. It remains the
   right answer for *parts* of the data once the periods are known, which is why decision 8 has a
   `retain_with_reason` treatment rather than pretending everything can be erased.
3. **Drop the snapshot entirely** and read the customer's current name through the relation.
   Cheapest of all. **Rejected:** it makes every past booking re-render with today's data, which is
   exactly the failure `serviceSnapshot` exists to prevent — and it would have rewritten history
   the day a customer corrected their surname.
4. **Crypto-erasure** — encrypt each customer's identifying columns under a per-customer key and
   destroy the key to erase. Elegant, and genuinely the shape that scales once clinical
   attachments are involved, since it covers R2 objects without touching them. **Rejected for v1:**
   it needs key management Calendra does not have, and it makes `@@unique([businessId, phone])` and
   any search by phone impossible without a separate blind index. Worth revisiting if the dental
   module's attachment volume makes per-object deletion impractical.

## Related

[[Customer-Entity-Design]] · [[Vertical-Records-Modules-Research]] · [[Multi-Tenancy]] ·
[[Audit-Logging]] · [[Security-Controls]] · [[Impersonation-Ghost-Mode]] · [[Data-Model]] ·
[[Decision-Index]] · [[Backlog]]
