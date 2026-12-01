---
title: Vertical Records Modules — Research & Options Brief
type: resource
status: draft
created: 2026-11-27
updated: 2026-11-27
tags: [research, modularity, verticals, dental, pricing]
source:
  - packages/db/prisma/schema.prisma
  - packages/config/src/index.ts
related:
  - "[[Customer-Entity-Design]]"
  - "[[Backlog]]"
  - "[[Multi-Tenancy]]"
  - "[[Roles-and-Permissions]]"
  - "[[ADR-0003-Backend-Only-Business-Logic]]"
---

# Vertical Records Modules — Research & Options Brief

> **Status: for review. Nothing here is decided and nothing is built.**
> This note is market research plus a design options analysis, prepared so the direction can be
> chosen before any code is written. Vendor figures are quoted from vendor pages as read on
> 2026-11-27 and are marked where unverified. The architecture sections are **proposals**, not
> documented behaviour — which is why this note is `status: draft` and sits in `06-Resources/`
> rather than `02-Domains/`. Per [[CLAUDE]] R1, do not cite it as current behaviour.

**The question asked:** can Calendra let a client keep domain-specific business data beyond
appointments — a dentist's per-tooth treatment record, a mechanic's vehicle-and-VIN service
history — and sell each of those as a switchable module?

**Research method note:** no Perplexity *search* tool is connected to this workspace (the
Perplexity connector present is "Perplexity Computer", which only imports dashboards). The
research below is from web search plus direct reads of vendor pages. Where a figure comes from a
third-party comparison site rather than the vendor, it says so.

---

## 1. Headline findings

1. **The blocker is not the tooth chart — it is that Calendra has no customer.** There is no
   `Customer` or `Patient` model. A customer exists only as `customerPhone` + `customerName`
   denormalised onto each `Booking`, plus an optional `userId` for registered platform users.
   A clinical record must outlive and span appointments, so **there is nothing to attach one to.**
   A per-business customer entity is the prerequisite for every vertical module, dental or not.
2. **An odontogram cannot be built out of user-defined custom fields.** It is a fixed anatomical
   structure (ISO 3950) with per-tooth, per-surface, time-ordered clinical events. "Plug and play"
   therefore has to mean *a registry of typed modules*, not a field builder — with generic custom
   fields kept as the escape hatch for the long tail.
3. **dentify.io does not appear to have an odontogram at all**, and dentify.mk names one exactly
   once without describing it anywhere. The feature the request is modelled on is the thinnest part
   of the product it is modelled on.
4. **The regional price ceiling is roughly €25–60 per practice per month**, an order of magnitude
   below US dental software ($179–$829/mo). This caps what a Calendra dental module can be sold for
   and argues for a cheap add-on on top of the existing subscription, not a separate product.
5. **Dental records are GDPR Article 9 special-category data.** This is the single largest
   non-engineering cost in the whole idea: DPA terms, retention rules, encryption, access audit,
   and export/erasure. It should be priced into the decision before the schema is.

---

## 2. Competitive landscape

### 2.1 The direct incumbent is in your own market, under two different sites

The brand "Dentify" runs two sites with **different prices and different feature claims**. Both
footers read `© Copyright 2017 - 2026`.

| | **dentify.io** | **dentify.mk** |
|---|---|---|
| Market framing | "available for the Balkans", "Worldwide" | North Macedonia; "првиот избор … низ целиот Балкан" |
| Site languages | English, Bosnian | Macedonian |
| Contact | `info@dentify.io`, **+387** 66 777 852 (Bosnia) | `info@dentify.mk`, **+389** 71 265 100 (N. Macedonia) |
| Tiers | Start / Medium / Clinic | BASIC / START / PREMIUM / ENTERPRICE *(sic)* |
| Prices shown | 0.00 € · 24.99 € / 269.00 € · 34.99 € / 399.00 € | 30.00 € · 325.00 € · 45.00 € / 425.00 € · 60.00 € / 605.00 € |
| Patient caps | 100 / 1 000 / 2 000 | 100 / 2 000 / 3 000 / 10 000 |
| Odontogram | **Not mentioned anywhere** | Named once on the homepage ("одонтограмот"), described nowhere |
| Founded | — | 2017; "стотици стоматолози" (hundreds of dentists), no number |

**Both pricing pages are ambiguous and should not be treated as firm.** Neither labels which of
the two prices per tier is monthly and which is yearly; the `.mk` page is dated 2023-04-05, shows
BASIC at both "30.00 €" and "Бесплатно", and leaves most feature cells blank rather than ticked.
Neither mentions ДДВ/VAT. Both advertise free data migration, training and support.

Features confirmed on the Dentify pages: digital patient card, therapy plan, performed
interventions, health questionnaire, digital signature consent, calendar by doctor or room,
online patient self-registration by QR code, SMS/e-mail reminders 24h before, 6-month recall,
birthday greetings, invoicing in multiple languages and currencies, **fiscal printer integration
and фискализација**, dental **lab orders** (they sell to заботехнички лаборатории too),
document upload, telemedicine (a pricing row only — never described), mobile app.

Not mentioned on any page read: **allergies, anamnesis, prescriptions, X-ray or image handling,
per-tooth charting detail, inventory, insurance/ФЗО, multi-location.**

### 2.2 The other local incumbent competes on compliance, not features

**SamPlus "MyMouth"** (`samplus.com.mk`) — a dental records program, first launched **2007**,
claimed as "најкорисната програма за евиденција во стоматолошка ординација" in North Macedonia.
Appears to be **installed Windows software**, not cloud (professional Windows installation, local
data protection, TeamViewer-style remote support). No pricing published.

Its differentiator is explicitly regulatory: it claims to meet the record-keeping requirements of
the **Health Fund (ФЗО) and Ministry of Health**, and sells support packages for problems with the
**ФЗО portal and МојТермин**, including signing-certificate issues. It mentions no odontogram,
allergies, anamnesis, prescriptions or SMS reminders.

> **Read this as the real competitive axis in MK: compliance plumbing, not clinical UI.** A modern
> cloud odontogram is a differentiator against SamPlus; ФЗО/МојТермин integration is a moat
> *against Calendra*.

### 2.3 Western dental software — where the feature bar actually is

The odontogram is table stakes outside the Balkans. Comparison sources agree that every major
product documents an odontogram plus periodontal charting; they differ on imaging and ePrescribe.
Curve Dental is described as having interactive odontograms, periodontal probing, treatment
planning and customisable chart notes; Open Dental as customisable charting for procedures,
conditions and histories; Dentally as charting with BPE/BEWE indices.

Pricing (mostly third-party estimates — vendors largely do not publish, and sources conflict):

| Product | Reported price | Confidence |
|---|---|---|
| Open Dental (self-host) | ~$199/mo/location year one, ~$149/mo after; no per-provider fee | consistent across sources |
| Open Dental Cloud | from ~$250/mo on top of support + $400 setup | single source |
| Practice-Web | $179/mo first 12 months, then $129 | single source |
| Dentally (UK) | from £125/mo per site, unlimited users | vendor-published |
| Curve Dental | not published; estimates $250–$600/mo | estimates conflict |
| Dentrix Ascend | quote-only; ~$399/mo to ~$800/mo claimed | estimates conflict |
| CareStack / Denticon | $829/mo and $795/mo starting | uncorroborated |
| Oryx Dental | $650/mo up to two providers | vendor-published |

One buyer's report claims real cost runs 1.5–3× the quoted monthly once hardware, IT and add-ons
are counted. **Per-location or per-provider pricing is the norm; per-seat is not.**

### 2.4 The closest *architectural* precedents

- **SimplyBook.me** is the model for modular selling: a base plan plus individually priced
  **"custom features"**, with the number of enabled custom features itself a tier gate — reportedly
  1 on Free, 3 on Basic, unlimited on Premium — and the **HIPAA/healthcare module gated to
  Standard (~$29.90) and above**. Reviews note almost every advanced function consumes a custom
  feature slot, and that it has **no deep clinical charting**.
- **Pabau** is the closest product analogue to where Calendra is heading: booking *plus* patient
  records, digital consent forms, treatment history, photos, prescriptions and lab management.
  Pricing is unpublished (third-party figures ~$62–$104/mo for one user) with messaging,
  telehealth and AI sold as separate add-on credits.

> SimplyBook.me validates the commercial model Calendra already has on its backlog (FEAT-17→22).
> Pabau validates the product shape. Neither has to be invented from scratch.

---

## 3. What an odontogram actually is, technically

This is the part worth getting right once, because a wrong tooth identifier is unfixable later.

### 3.1 Use FDI / ISO 3950 two-digit notation

- The standard is **ISO 3950:2016, "Dentistry — Designation system for teeth and areas of the oral
  cavity"** (the 1984 edition is withdrawn). FDI notation and ISO 3950 notation are the same thing.
- First digit = quadrant, second = position counted from the midline.
- **Permanent teeth:** quadrants 1–4 → `11`–`18`, `21`–`28`, `31`–`38`, `41`–`48` (32 teeth).
- **Primary teeth:** quadrants 5–8 → `51`–`55`, `61`–`65`, `71`–`75`, `81`–`85` (20 teeth).
- **The chart is drawn in the dentist's view**: the patient's right side appears on the *left* of
  the chart. Getting this backwards is the classic bug.
- **Never mix FDI with the US Universal numbering system (1–32).** A mixed record is a clinical
  error, not a display preference. Store FDI; convert only at the edge if ever needed.

**Store the two-digit FDI code itself** (e.g. `"46"`), not a 0–31 array index. It is stable,
human-readable in the database, and covers mixed dentition without a second scheme.

*Unverified:* the ISO text itself was not read. Its rules for supernumerary and missing teeth and
for surface coding are **not confirmed**. One vendor convention appends `s` to the nearest tooth
for supernumeraries; treat that as vendor-specific, not standard. Decide Calendra's own convention
explicitly and write it down.

### 3.2 Record events, not state

A dental chart has to answer *"what was done to tooth 46, and when"* — not merely *"what does 46
look like now"*. So the storage shape is an **append-only clinical event log, with current tooth
state derived** from it.

This falls out well for three separate reasons: it gives history over time for free, it suits
special-category data that must be auditable rather than silently overwritten, and it matches the
existing `AuditLog` discipline in the schema.

Sketch, for discussion only:

- `ToothEvent` — `patientId`, `toothCode` (FDI), `surfaces` (set), `eventType`, `performedAt`,
  `performedByStaffId`, `bookingId?`, `notes`, `materialOrProduct?`, soft-delete + supersede
  rather than hard edit.
- Surface vocabulary (app-level, not ISO-confirmed): mesial, distal, buccal/facial,
  lingual/palatal, occlusal/incisal.
- Tooth state derived from events: sound, caries, filled, crown, bridge abutment, pontic, root
  canal treated, implant, extracted/missing, impacted, supernumerary.
- `PatientHealth` — allergies, chronic conditions, medications, pregnancy, smoking, free-text
  anamnesis, plus a signed-consent record. **Allergies must be a first-class flagged field**, not
  a note, because the UI has to shout about them.
- `TreatmentPlan` → `TreatmentPlanItem` — proposed per-tooth work with price, so a plan can
  become a quote and then an appointment. This is where the module earns money rather than just
  storing data.

> Note how little of this is dentistry-specific: patient, health flags, event log, plan, price.
> The dental part is the *tooth axis* and the *vocabulary*. That is the clue to the architecture.

---

## 4. The architecture problem

### 4.1 The prerequisite: there is no customer entity

Verified in `packages/db/prisma/schema.prisma`:

```prisma
model Booking {
  userId        String?  @map("user_id")   // null for unregistered customers
  customerPhone String   @map("customer_phone") // E.164 — always stored
  customerName  String   @map("customer_name")
  // …
  @@index([customerPhone])
}
```

There is **no `Customer` model, no `Patient` model, and no `customerId` anywhere in the schema.**
`User` exists, but it is the platform-account model (it carries `passwordHash`, `role`,
`twoFactorSecret`) and most booking customers have no account at all.

Consequences:

- A client cannot today see "all appointments for this person", only "all bookings with this phone
  string" — and only by phone equality.
- There is nowhere to hang a tooth chart, an allergy list, a vehicle, or a financial balance.
- The same human at two businesses must stay **two separate records** — tenant isolation
  ([[Multi-Tenancy]]) is not optional for health data, and cross-tenant sharing of a patient record
  would be a serious breach, not a feature.

**Therefore: a per-business `Customer` entity, scoped by `businessId` and resolved on normalised
E.164 phone, is step one of this entire epic.** It is also independently valuable — it is the
missing CRM layer behind repeat-customer history, no-show counts and marketing — and it connects
to the already-planned phone+OTP auth unification.

> **Designed in [[Customer-Entity-Design]]** (2026-11-27), which also found that the E.164 phone
> invariant this depends on is **unenforced on three of the five write paths** — so a fix has to
> precede the entity, or the backfill groups the same person into several customers.

`customerPhone` being indexed makes backfill tractable: group existing bookings by
`(businessId, customerPhone)`, mint a customer per group, keep the denormalised name/phone on
`Booking` as the historical snapshot (same principle as `serviceSnapshot`).

### 4.2 Three ways to be "plug and play"

| | **A — Hardcode each vertical** | **B — Generic custom fields** | **C — Typed record modules** |
|---|---|---|---|
| Shape | A dental feature, then a mechanic feature | Client-defined fields on customer/booking (EAV or JSONB) | Small set of first-class modules, each with real tables, each behind a feature key |
| Odontogram possible? | Yes | **No** | Yes |
| Validation / reporting | Yes | Weak — everything is a string | Yes |
| Client self-service | None | Full | None (platform ships modules) |
| Cost of vertical #2 | Full rebuild | Near zero | Moderate, on a shared spine |
| Fits FEAT-17→22? | No | Partly | Yes |

**Recommendation for review: C as the backbone, B as the escape hatch.**

C alone cannot cover the long tail — every client wants one odd field, and shipping a release for
each is not a business. B alone cannot produce an odontogram, a VIN decode, a service-due
calculation or any report, because generic fields have no semantics the server can act on.
Together they cover both: typed modules for anything with behaviour, custom fields for anything
that is merely *recorded*.

The shared spine all modules sit on: `Customer` → attachments (files/images) → an append-only
event log → flagged health/safety fields → a plan/quote object → reminder rules. **Dental and
mechanic differ mainly in the axis of the event log** (tooth code vs vehicle) **and the
vocabulary.** Build the spine once.

### 4.3 It must hang off the entitlement epic, which is unbuilt

[[Backlog]] already carries exactly the infrastructure this needs, and **none of it exists**:

| | | Status |
|---|---|---|
| FEAT-17 | Feature registry — stable keys, per-locale names, cost basis | open |
| FEAT-18 | Per-business entitlements, resolvable in one query | blocked on 17 |
| FEAT-19 | `requireFeature("key")` middleware — **the enforcement boundary** | blocked on 18 |
| FEAT-20 | Feature-aware UI from a single source | blocked on 18 |
| FEAT-21 | Internal grant/revoke UI | blocked on 18 |
| FEAT-22 | Usage metering for pay-as-you-go | blocked on 17 |

A dental module built before FEAT-17→19 would be a hardcoded path that cannot be switched off for
a client who has not paid — precisely what the stated direction forbids. It would also have to
honour the existing rules: entitlement separated from preference, enforcement server-side with the
frontend merely hiding ([[ADR-0003-Backend-Only-Business-Logic]]), and internal writes still bound
by the business's own configuration ([[ADR-0009-Internal-Writes-Respect-Business-Policy]]).

Proposed feature keys: `records_core` (the customer entity + attachments), `records_dental`,
`records_vehicle`, `records_custom_fields`, `records_reminders`.

### 4.4 Dependency order

```
Customer entity  ──►  FEAT-17 registry  ──►  FEAT-18 entitlements  ──►  FEAT-19 guard
                                                                            │
                                   ┌────────────────────────────────────────┤
                                   ▼                    ▼                   ▼
                            records_dental      records_vehicle     records_custom_fields
```

Nothing to the right of the guard should start before it exists.

---

## 5. Scope sketch — "Dental Records v1"

Deliberately smaller than Dentify, and aimed at what Dentify and SamPlus both leave thin.

**In:** interactive FDI odontogram (adult + primary, dentist's view); per-tooth intervention log
with surfaces and history; tooth state derived from events; allergy and chronic-condition flags
surfaced loudly on the appointment screen; anamnesis questionnaire; treatment plan with per-item
price that can become a quote; image/document attachments per patient and per tooth; the
patient's own appointment history, which Calendra already owns.

**Out of v1:** periodontal charting (BPE/BEWE) — a second, denser grid; X-ray device integration;
prescriptions (regulated); insurance/ФЗО claims; fiscalization; lab orders; inventory.

**The honest differentiator.** Calendra is not going to out-feature Open Dental. What it has that
the incumbents do not is **the booking funnel already attached** — public booking page, OTP,
deposits, reminders, three languages. Dentify bolts weak booking onto records; SamPlus has a
desktop record book and no reminders at all. Calendra would be selling *records bolted onto real
booking*, which is the better direction to approach from. Three languages (mk/en/sq) is also a
genuine edge: every vendor read here is monolingual, and Albanian-language dental practices in
North Macedonia are an underserved segment.

### 5.1 The mechanic module, as the test of the pattern

Worth sketching only to prove the spine generalises — **not to build second**.

`Vehicle` (owned by `Customer`, not by a booking): VIN, plate, make, model, year, engine,
odometer readings over time. The event log axis becomes the vehicle instead of the tooth; the
vocabulary becomes services performed. Two things are genuinely new:

- **VIN decoding.** The US NHTSA vPIC API is free and public but is poor for European vehicles;
  European VIN decoding is generally a paid service. Treat it as a metered feature (FEAT-22) and
  verify coverage for the MK vehicle fleet before promising it. Also note a VIN is 17 characters
  with no I, O or Q — validate it, including the check digit.
- **Service-due reminders** — "service A at 15 000 km or 12 months, whichever first". This needs
  a rule engine over *both* date and odometer, which the date-only `ReminderQueue` cannot express.
  **Do not extend `ReminderQueue` casually**: it currently writes `sentAt` first as its
  concurrency claim, and on an environment with no SMS provider it marks rows sent while nothing
  is delivered (IMP-32). That trap must be fixed before any new reminder class is added.

Reminders on "service A / service C" are the commercially interesting half of the mechanic case
and they are mostly *not* vertical-specific — a 6-month dental recall is the same mechanism.
A generic **recall-rule engine** may be a better second module than vehicles.

---

## 6. Legal and compliance — the real cost

**This is health data.** Under GDPR Article 9, data concerning health is prohibited from
processing unless a condition in Article 9(2) applies — for a clinic, normally 9(2)(h), healthcare
provision — and that condition sits **on top of** an Article 6 basis, it does not replace it.
North Macedonia's data protection law is GDPR-aligned; MK specifics were not researched here and
must be checked with a local lawyer.

What that means concretely for Calendra:

- **Calendra becomes a processor** under Article 28 for clinical data; the clinic is the
  controller. A compliant DPA is required, covering purposes, security measures, sub-processor
  restrictions and breach-notification timelines. Vendor DPAs in this space typically push the
  Article 9 condition onto the customer — Calendra should do the same, explicitly.
  **Sub-processors already in use (Neon, Railway, Vercel, Cloudflare R2, Twilio) all have to be
  named and covered**, and R2 object storage for X-rays needs particular care.
- **Article 32**: encryption at rest and in transit, pseudonymisation, access control. Clinical
  records should be readable only by that business's own staff — tenant scoping becomes a
  compliance control, not just a correctness one.
- **Article 30** records of processing, including retention periods. **Medical record retention
  periods were not established by this research** and are set by national rules; this is an open
  question, and it conflicts with the vault's own "never delete, archive" instinct.
- **Impersonation / ghost mode must be reconsidered.** Calendra already has internal
  impersonation. A platform admin silently reading a patient's dental record is a different act
  from reading their haircut booking. Expect to need: clinical records excluded from impersonation
  by default, or an explicit, audited, consent-backed break-glass path.
- **Access audit on read, not just write.** For health data, *who looked* is itself a record.

### ФЗО / МојТермин — resolved, no obligation

**Settled 2026-11-27 by the product owner: private dental practices are not obliged to report
into МојТермин at all.** This closes the largest open risk in the original brief.

Desk research had been inconclusive — private *hospitals* have been told to report examinations
and interventions into МојТермин, and practices outside the ФЗОМ network are bound by the
Chamber's minimum-price list (prices, not e-booking) — so the question was escalated rather than
guessed. Recorded here because the answer changes the plan:

- **No integration work is required** for the dental module to be sellable. Calendra does not
  become a double-entry burden, which was the scenario that could have killed the vertical.
- **SamPlus's ФЗО/МојТермин support is a service, not a moat.** It sells help with a portal
  clinics use anyway; it is not a compliance gate Calendra has to clear. The competitive axis
  reverts to product quality, where a modern cloud odontogram wins against desktop software from
  2007.
- The GDPR Article 9 obligations above are **unaffected** — they come from data protection law,
  not from health-system reporting.

---

## 7. Risks

| Risk | Why it matters | Mitigation |
|---|---|---|
| **Health data liability** | A breach of dental records is a different magnitude from a leaked haircut booking | Legal review *before* schema; DPA; encryption; read-audit; narrow impersonation |
| ~~**ФЗО/МојТермин obligation unknown**~~ | ~~Could make Calendra a double-entry burden~~ | **Closed 2026-11-27 — no obligation exists** (§6). No integration needed |
| **Price ceiling ~€25–60/mo regionally** | Caps the module's revenue; a full clinical suite cannot be funded at that price | Thin, differentiated v1 as a paid add-on; do not chase Open Dental's feature list |
| **Focus cost** | 89 open backlog items; Casys unbuilt; no SMS provider (IMP-32 — **no customer can finish an OTP booking today**); **production's database has been unreachable since 2026-11-17** and the Neon allowance resets 2026-12-01; CI's automatic triggers paused; Night Shift redesign half-done | Sequence this *after* launch-blocking work, not instead of it |
| **Building before FEAT-17→19** | Produces an un-sellable hardcoded path, against the stated direction | Entitlement infra first, no exceptions |
| **Clinical correctness** | A wrong tooth number or a missed allergy flag is a patient-safety issue, not a bug | FDI stored as the standard code; dentist-view orientation tested; allergies first-class; a real dentist reviews v1 |
| **Scope gravity** | Dentists will immediately ask for perio charting, X-rays, prescriptions, ФЗО claims | Written v1 boundary; everything else to [[Backlog]] |

---

## 8. Open questions for the product owner

1. **Is this the next epic, or after launch?** IMP-32 (no SMS provider) and FEAT-01 (Casys) block
   revenue today; this does not.
2. **One vertical deeply, or the generic spine first?** Dental-only is faster to a sale; the spine
   plus custom fields serves every existing client sooner.
3. **Who is the buyer** — existing Calendra salons expanding, or net-new dental clinics? Net-new
   means competing with SamPlus's compliance story and Dentify's installed base.
4. **Price shape** — per-module add-on, a "Clinic" plan tier, or per-patient-record metering?
   SimplyBook.me's custom-feature-slot model is the closest proven precedent.
5. **Is a real dentist available to validate v1?** Without one this should not be built.
6. **Who holds controller liability** in the contract, and is there budget for the legal review?
7. **Does the mechanic case have a named prospect**, or is it hypothetical? It changes whether the
   spine needs to generalise now or later.

## 9. Proposed backlog rows

**Added to [[Backlog]] on 2026-11-27** as three epics, after the owner confirmed the business model
(the booking platform plus per-vertical add-ons) and chose dental first. The authoritative IDs and
detail live there, not here — rule R3:

| Epic | Rows | Note |
|---|---|---|
| 🧩 **Shared records spine** | FEAT-34 → FEAT-40 | Customer entity, phone repair, backfill, customer API, records core, custom fields, recall engine |
| 🦷 **Dental records module** | FEAT-41 → FEAT-48, **FEAT-66** | Patient, odontogram, tooth log, allergies, treatment plan, attachments, consent; perio explicitly post-v1. **Specified 2026-12-01 → [[Dental-Chart-Specification]]** |
| 🧩 **Module layer** | **FEAT-64, FEAT-65** | Modules as the unit of sale above the feature-key registry → [[ADR-0013-Modules-Are-The-Unit-Of-Sale]] |
| 🍽️ **Restaurant table booking** | FEAT-49 → FEAT-58 | Parked, P3 → [[Restaurant-Module-Research]] |
| 🔧 **Repair shop module** | FEAT-59 → FEAT-62 | Parked, P3 |
| Blockers and decisions | ~~FIX-33~~, DISC-22, DISC-23, DISC-24 | **FIX-33 done 2026-11-27** → [[2026-11-27-customer-phone-normalisation]]. **DISC-23 now gates FEAT-34**, since the erasure call decides column nullability |

> **Numbering note:** these rows were first drafted as FEAT-33→61 and shifted by one, because a
> concurrent session claimed **FEAT-33** for *"bring back the second environment"* while this brief
> was being written. Avoiding that collision matters — DISC-19 exists precisely because one `FIX`
> number ended up naming two items.

## Sources

Vendor pages read 2026-11-27: [dentify.io pricing](https://dentify.io/en/pricing/) ·
[dentify.io](https://dentify.io/en/) ·
[dentify.io one-click](https://dentify.io/en/dental-practice-management-in-one-click/) ·
[dentify.mk ceni](https://dentify.mk/ceni/) · [dentify.mk moduli](https://dentify.mk/moduli/) ·
[dentify.mk](https://dentify.mk/) · [dentify.mk za nas](https://dentify.mk/za_nas/) ·
[dentify.mk digitalna kartoteka](https://dentify.mk/moduli/digitalna-kartoteka/) ·
[dentify.mk digitalen potpis](https://dentify.mk/moduli/digitalen-potpis/) ·
[samplus.com.mk](https://samplus.com.mk/)

Standards: [FDI World Dental Federation notation](https://en.wikipedia.org/wiki/FDI_World_Dental_Federation_notation) ·
[Dental notation](https://en.wikipedia.org/wiki/Dental_notation) ·
[ISO 3950](https://www.iso.org/standard/9600.html)

Pricing and market (third-party comparison sites; figures conflict):
[DentalStack cost guide](https://www.dentalstack.io/blog/average-cost-of-dental-software) ·
[PracticeSignal buyer's report](https://practicesignal.com/dental/buyers-report-q1-2026) ·
[Pabau practice management](https://pabau.com/blog/practice-management-software/) ·
[Medesk Pabau review](https://www.medesk.net/en/blog/pabau-review/) ·
[SimplyBook.me pros & cons](https://schedulingkit.com/pros-and-cons/simplybook-pros-and-cons) ·
[SimplyBook.me on Capterra](https://www.capterra.com/p/140086/Simplybook-me/) ·
[Best software for dentists](https://www.dododentist.com/en/best-software-for-dentists/) ·
[Shopmonkey shop software comparison](https://www.shopmonkey.io/blog/best-auto-repair-shop-management-software-2026-top-picks-compared) ·
[Auto shop software prices](https://autoshopcosts.fyi/) ·
[Torque360 pricing breakdown](https://blog.torque360.co/auto-repair-software-pricing-2026/)

Compliance: [Kiteworks Article 9 healthcare](https://www.kiteworks.com/gdpr-compliance/gdpr-article-9-healthcare-compliance-france/) ·
[Kiteworks national health data laws](https://www.kiteworks.com/gdpr-compliance/european-healthcare-compliance-national-laws/) ·
[Dentistry.co.uk GDPR](https://dentistry.co.uk/2025/09/17/gdpr-and-data-protection-how-safe-is-your-practice-compliance-article/)

МојТермин (inconclusive): [Вечер](https://www.vecer.press/pandorinata-kutija-so-biznis-operacziite-otvorena-intervencziite-na-privatno-gi-nema-na-mojtermin/) ·
[Стоматолошка комора](https://skm.mk/2024/09/03/pojasnuvanje-vo-vrska-so-primena-na-listata-na-stomatoloshki-uslugi-so-minimalni-referentni-ceni/) ·
[ЗПЛРМ](https://www.zplrm.org.mk/?p=3539)

## Related

[[Customer-Entity-Design]] · [[Backlog]] · [[Multi-Tenancy]] · [[Roles-and-Permissions]] ·
[[ADR-0003-Backend-Only-Business-Logic]] · [[ADR-0009-Internal-Writes-Respect-Business-Policy]] ·
[[Overview]]
