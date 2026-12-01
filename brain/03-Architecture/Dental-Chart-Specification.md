---
title: Dental Chart — Specification
type: architecture
status: draft
created: 2026-12-01
updated: 2026-12-01
tags: [dental, odontogram, records, specification]
source:
  - packages/db/prisma/schema.prisma
related:
  - "[[ADR-0013-Modules-Are-The-Unit-Of-Sale]]"
  - "[[Vertical-Records-Modules-Research]]"
  - "[[Customer-Entity-Design]]"
  - "[[ADR-0011-Erasure-Is-Anonymisation-In-Place]]"
  - "[[Backlog]]"
---

# Dental Chart — Specification

> **Proposal, nothing built.** This sharpens [[Backlog]] FEAT-42 → FEAT-45 into something
> buildable. It sits behind the dental module ([[ADR-0013-Modules-Are-The-Unit-Of-Sale]]) and
> behind the `Customer`/`Patient` entities ([[Customer-Entity-Design]], FEAT-34 and FEAT-41).

## 1. The reference, and what it settles

The owner pointed at **Appointzy** (`info.appointzy.app#dental-chart`) — a Macedonian product at
**from 1500 MKD/month**, doing booking *and* a dental chart, so the closest competitor found.
Its chart is good, and studying it settles several things I had left open in
[[Vertical-Records-Modules-Research]].

**Copy, because they are right:**

| Theirs | Why |
|---|---|
| Two-digit FDI grid, dentist's view, **sides labelled explicitly** ("Десна страна" / "Лева страна") | Labelling the sides removes the left/right ambiguity entirely rather than relying on everyone knowing the convention |
| Status vocabulary separating **"done here" from "pre-existing"** | The single best idea on their page — see §3 |
| Per-surface marks, two-letter codes (`Пломба ОД` = filling, occlusal-distal) | Matches how dentists write it |
| **Who, what, when** per tooth — `21.09 Завршено: Пломба ОД, Dr. Nikolovska` | Staff attribution per event, not per visit |
| **"View how the chart looked on any past day"** | Forces an append-only design; see §5 |
| **Allergy as a banner on the chart** — "Медицинско предупредување: Алергија на пеницилин" | Answers *where* FEAT-44's flag has to appear, not just that it exists |
| Summary counts in the header — findings / planned / completed | Cheap, and it is what a dentist scans first |
| Treatment plan as a numbered **PDF with prices**, recording what the patient **accepted or declined** | The accept/decline record is a liability feature, not a convenience |
| Service catalogue seeded from the **Dental Chamber minimum price list**, bulk-addable | See §8 — probably the highest-value onboarding feature on their whole page |

**Beat, because they do not have it:**

- **Primary teeth.** Their grid is adult only (18→11, 21→28, 48→41, 31→38); 51–85 do not appear and
  the page does not claim them. Paediatric dentistry is a real segment and mixed dentition needs
  both arches at once.
- **Anamnesis and consent.** They surface an allergy alert and nothing else — no medical-history
  form, no consent capture, no prescriptions, no lab orders, no perio charting.
- **mk / en / sq.** Their page is Macedonian with an untested `/en/` and `/me/`. Albanian-language
  practices in North Macedonia are unserved.
- **Modules.** They hardcode per industry → [[ADR-0013-Modules-Are-The-Unit-Of-Sale]].

## 2. Tooth identity

**FDI / ISO 3950 two-digit, stored as the code itself** (`"46"`, `"61"`), never a 0–31 array index.

```
PERMANENT                             dentist's view — patient's RIGHT on the chart's LEFT
  18 17 16 15 14 13 12 11  │  21 22 23 24 25 26 27 28     upper
  48 47 46 45 44 43 42 41  │  31 32 33 34 35 36 37 38     lower

PRIMARY
        55 54 53 52 51  │  61 62 63 64 65                 upper
        85 84 83 82 81  │  71 72 73 74 75                 lower
```

**Label the sides on screen.** Getting the orientation backwards is the classic bug in this kind of
UI and it is invisible until a dentist treats the wrong tooth.

**Never mix FDI with US Universal (1–32).** A mixed record is a clinical error, not a display
preference. → [[Vertical-Records-Modules-Research]] §3.1.

## 3. The two axes: what, and whose

Appointzy's legend is six items: *finding, planned, done here, pre-existing, missing, has note.*
That mixes two different questions, and separating them is the right move:

- **`eventType` — what it is.** `caries`, `filling`, `root_canal`, `crown`, `bridge_abutment`,
  `bridge_pontic`, `implant`, `extraction`, `missing`, `note`.
- **`state` — its standing.** `finding` · `planned` · `done_here` · `pre_existing` · `resolved`.

A filling can be `pre_existing` or `done_here`; caries is a `finding` until it is `resolved`. One
enum could not express that without a combinatorial mess.

**Why `done_here` vs `pre_existing` earns its own field:** it separates what this practice did from
what it inherited. That distinction carries the liability conversation, the billing conversation
and the patient conversation, and it cannot be reconstructed afterwards from a mutable chart.

## 4. Surfaces

`M` mesial · `D` distal · `B`/`F` buccal/facial · `L`/`P` lingual/palatal · `O` occlusal
(posterior) / `I` incisal (anterior).

Stored as a set, rendered as the conventional concatenation — `["O","D"]` → `OD`. Empty means
whole-tooth (an extraction, an implant). ISO 3950's own surface coding was **not** verified, so
treat this vocabulary as app-level and write it down rather than implying a standard.

## 5. Append-only, with state derived

```prisma
model ToothEvent {
  id           String   @id @default(uuid())
  patientId    String   @map("patient_id")
  toothCode    String   @map("tooth_code")   // FDI: "46", "61"
  surfaces     String[]                      // ["O","D"]; empty = whole tooth
  eventType    ToothEventType @map("event_type")
  state        ToothEventState
  detail       Json?                         // typed per eventType — NEVER personal data
  performedAt  DateTime @map("performed_at") // clinical date
  recordedAt   DateTime @default(now()) @map("recorded_at") // when it was entered
  staffId      String   @map("staff_id")     // who
  bookingId    String?  @map("booking_id")
  supersededById String? @map("superseded_by_id") // corrections chain; never a hard edit
  notes        String?
}
```

Three consequences, all of them wanted:

1. **Current tooth state is a fold over that tooth's events**, never a stored column. Two writers
   cannot disagree about it.
2. **Time-travel is free.** "How did this chart look on 14 September?" is the same fold with
   `recordedAt <= T`. This is why the design must be append-only: a mutable current-state table
   cannot answer it at any price, and Appointzy advertises the answer.
3. **Corrections are superseding events, not edits.** The record of a mistake is part of a clinical
   record.

**`performedAt` and `recordedAt` are different dates and both matter** — work done last Tuesday and
entered today is normal, and a chart that conflates them will misreport both the clinical timeline
and the audit trail.

**On `detail`:** root canals record a canal count (Appointzy shows "Канал, 3 канала"), crowns a
material, and so on. A typed-per-`eventType` detail bag is the right shape — but
[[ADR-0011-Erasure-Is-Anonymisation-In-Place]] decision 9 says personal data never goes in
free-form JSON. **Clinical detail is fine here; a patient's name or phone is not.** State it in the
schema comment, or the next person will put a referrer's name in it.

## 6. The chart screen

- The two arches as §2, **sides labelled**, primary arch shown for a patient whose record says so
  or on demand (mixed dentition shows both).
- A tooth renders its derived state: colour for the dominant condition, a surface overlay, a marker
  for "has note". **The legend must be on the screen** — six statuses is more than a reader will
  infer from colour, and Appointzy's own page does not state what its colours mean.
- **Tap a tooth** → its item list (type, surfaces, state, date) and its dated history with staff
  names.
- **Header:** patient, age (so `Patient.dateOfBirth`, FEAT-41), and the counts — findings,
  planned, completed.
- **Allergy / medical-alert banner, always visible on the chart**, not on a separate tab. This is
  the one piece of UI placement worth treating as a requirement rather than a preference.

## 7. Treatment plan

`TreatmentPlan` → `TreatmentPlanItem`, each item a proposed `eventType` + tooth + surfaces + price.
Planned items appear on the chart as `state: planned`, which is how a plan and a chart stay one
thing rather than two.

- Export a **numbered PDF with prices** for the patient.
- **Record acceptance per item** — accepted, declined, deferred, with a date. "What the patient
  declined" is the half that protects the practice later.
- Accepting an item does not perform it; performing it writes a `done_here` event that supersedes
  the `planned` one.
- All pricing server-side → [[ADR-0003-Backend-Only-Business-Logic]].

## 8. Seed the catalogue from the Chamber price list

A dentist's service catalogue is a hundred-plus items, and typing it is where onboarding dies.
Appointzy seeds it from the **Стоматолошка комора** (Macedonian Dental Chamber) list of services
with minimum reference prices, bulk-addable and then adjustable.

Calendra should do the same, and it is cheap: a seed file of `(code, name mk/en/sq, reference
price)` plus a bulk-add step in onboarding. [[Vertical-Records-Modules-Research]] already notes the
Chamber publishes that list and that practices outside the ФЗОМ network are bound by it — so the
numbers are both available and the ones a dentist expects to see. **Reference prices are a default,
never a constraint**: the business sets its own.

→ **FEAT-66.** Worth doing even if the chart slips, because it shortens onboarding for the
Reservations module alone.

## 9. Scope

**In v1:** the chart (§2–§6), the event log, allergy/medical flags with the banner, anamnesis
questionnaire, treatment plan with PDF and accept/decline, clinical attachments, the Chamber seed.

**Out of v1:** periodontal charting (FEAT-48 — a second, denser grid, and Appointzy has none
either), prescriptions, lab orders, imaging-device integration, insurance/ФЗО claims,
fiscalization.

## 10. Open questions

1. **Primary teeth: always both arches, or driven by age?** Age is a guess; mixed dentition is
   real between roughly 6 and 12. Suggest: both arches available always, the primary one collapsed
   by default unless the patient has primary-tooth events.
2. **Who may write a clinical event** — any `clientManager`, or only staff marked as clinicians?
   `StaffMember` has no professional role today. Attribution is only meaningful if it is restricted.
3. **Does a declined plan item stay on the chart?** It is clinically relevant and commercially
   awkward. Suggest: yes, visible to staff, excluded from the patient PDF after decline.
4. **Tooth-level vs mouth-level findings** — bruxism, hygiene, occlusion have no tooth code. A
   mouth-level event (`toothCode: null`) or a separate note type?
5. **Does the chart need to export?** A patient changing practice is entitled to their record; this
   overlaps [[ADR-0011-Erasure-Is-Anonymisation-In-Place]]'s export half.

## Related

[[ADR-0013-Modules-Are-The-Unit-Of-Sale]] · [[Vertical-Records-Modules-Research]] ·
[[Customer-Entity-Design]] · [[ADR-0011-Erasure-Is-Anonymisation-In-Place]] · [[Backlog]]
