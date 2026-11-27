---
title: Restaurant Module — Research & Options Brief
type: resource
status: draft
created: 2026-11-27
updated: 2026-11-27
tags: [research, restaurants, verticals, availability, pricing]
source:
  - packages/db/prisma/schema.prisma
  - apps/api/src/services/availability.service.ts
related:
  - "[[Vertical-Records-Modules-Research]]"
  - "[[Customer-Entity-Design]]"
  - "[[Availability-Engine]]"
  - "[[ADR-0001-Slot-Fit-Check]]"
  - "[[ADR-0002-Slot-Granularity]]"
---

# Restaurant Module — Research & Options Brief

> **Status: for review, low priority.** The owner has explicitly parked this behind the dental
> work. It is written now so the *shape* of the platform accounts for it — several decisions in the
> dental and customer work get easier once you know a restaurant module is coming.
> §2–§5 are researched facts about the domain and the market; §6 onward is proposal. Per
> [[CLAUDE]] R1, do not cite §6+ as behaviour.

**The idea being researched:** sell restaurants a booking add-on where the restaurant draws its own
floor layout, places tables, and sees at a glance which are occupied and which are free.

---

## 1. Headline findings

1. **A restaurant reservation is not an appointment, and Calendra's availability engine cannot be
   reused.** Appointments allocate *a person for a duration*. Reservations allocate *a table — or
   a combination of tables — sized to a party, for a turn time, under a global throughput cap*.
   Four of those five concepts have no analogue in the current engine. This is the real cost of the
   module, not the floor-plan drawing.
2. **`Booking` requires `staffId` and `serviceId`, both non-null.** A restaurant reservation has
   neither. This is the first place the "plug and play" ambition actually collides with the schema,
   and it forces a decision that also affects dental (§7).
3. **Two of Calendra's three signature rules do not apply.** The slot fit-check
   ([[ADR-0001-Slot-Fit-Check]]) assumes one resource and one duration; slot granularity
   ([[ADR-0002-Slot-Granularity]]) derives the grid from the shortest active service, and
   restaurants have no services — they use fixed intervals, typically 15 minutes.
4. **The floor plan is the easy part and the wrong thing to lead with.** Vendor implementations are
   a well-trodden pattern (canvas, shapes, x/y + rotation, sections, draft vs published). The hard
   part is the allocation logic behind it.
5. **The market has a cheap floor.** Resos publishes a free tier with core floor-plan tools and
   paid plans from ~$47/month with no cover fees; Tablein starts at €67/month for 50 reservations.
   That is the price Calendra would compete at regionally — far below OpenTable's
   $149–$499/month **plus $1.00–$1.50 per network cover.**

---

## 2. The domain, in the vocabulary the industry uses

Getting these names right matters — they are what a restaurateur will say on a sales call.

| Term | Meaning | Why it matters to the model |
|---|---|---|
| **Cover** | One diner. A party of four is four covers. | The unit of capacity and of reporting, not "bookings" |
| **Turn time** | How long a table stays occupied. A 1.5h turn on a 17:00 booking makes the table next bookable at 18:30. | Replaces `durationMinutes`. **Varies by party size, daypart, and dining area** — not a single per-service constant |
| **Turns** | How many times a table is reused per service. Casual dining ~1.5–2.5; fine dining ~1.0–1.5 *(single secondary source)* | The restaurant's core economic metric |
| **Pacing** | A cap on covers seated per interval — a common default is **10 covers per 15 minutes**. Set by how fast the kitchen can plate. | **A global throughput constraint with no analogue in Calendra today.** A slot can be free on every table and still be unbookable |
| **Shift / daypart** | Lunch, dinner, brunch — each with its own hours, turn times and pacing | Richer than `BusinessHours`, which has no concept of named, overlapping service periods |
| **Section / zone** | A group of tables, often one server's patch — dining room, bar, terrace | Needed for the layout, for service, and for per-area reporting |
| **Table combination** | Approved sets of tables pushed together for large parties | The source of the hardest correctness problem (§4) |
| **Waitlist** | Parties waiting for a table, quoted an estimated wait | Best modelled as a short, expiring hold on specific capacity |
| **Walk-in** | A party with no reservation, seated on the spot | Must be bookable *from the floor plan*, retroactively occupying a table |

**Turn time is the concept to get right.** Research consistently says to set it by table type,
daypart and service format, then adjust from observed real departures and cleaning time. A single
global turn time will be wrong everywhere.

---

## 3. The floor plan — a settled pattern

Vendor help pages (Resos, Wix Restaurants, Square, Odoo, ClubSpot, Maitre'D) converge on the same
design, so there is little to invent:

**Hierarchy:** `Business → FloorPlan (one per room or level) → Section/Zone → Table`.

**Table geometry:** shape, dimensions, **x/y coordinates and rotation**. Resos exposes rotation and
x/y as editable numeric fields alongside drag-and-drop, which is worth copying — dragging alone
makes a tidy grid impossible.

**Table capacity:** minimum **and maximum** covers per table. The minimum matters commercially — it
is what stops a party of two being seated at a six-top on a Saturday night.

**Editor affordances seen across vendors:** a side panel of draggable shapes, click-to-place,
select-to-edit properties, undo/redo, and a **draft vs published** layout state so a half-rearranged
floor never reaches the booking page.

**Two design rules worth stealing verbatim:**

1. **Keep layout geometry separate from operational history.** Square's docs state it directly:
   deleting a table from the layout must not delete its history. So a table is soft-deleted
   (`isActive`), exactly as [[Data-Model]] already does elsewhere, and past reservations keep
   pointing at it.
2. **Reservations attach to a table *or a table group*,** not only to a single table — otherwise
   combinations cannot be represented at all.

The live service view is the same canvas in a second mode: tables coloured by state (free, booked,
seated, finishing), and the host **drags a reservation onto a table** to seat it.

---

## 4. The allocation problem — where the real work is

Given a party size, a requested time, and a floor of tables with capacities, turn times and
approved combinations, decide whether the booking fits and on what.

What the research establishes:

- **Reserve every component of a combination atomically.** A system-design write-up is explicit
  that approved combinations must be booked as a unit, so a combined reservation cannot
  half-conflict. Calendra already has the right instinct and the right tool here — the
  `slotConflictWhere()`-inside-`$transaction` pattern from DISC-18 is exactly the shape needed,
  just over a set of tables instead of one staff member.
- **Availability is the intersection of three constraints**, and all three must pass: a table (or
  approved combination) whose min/max covers fit the party, free for the whole turn time; *and* the
  pacing cap for that interval not yet exhausted.
- **A waitlist offer is a short hold on that exact capacity**, with a deadline and a recoverable
  confirmation — not a queue of hopefuls.

What the research does **not** establish, and I will not invent: there is no published
party-size-to-table allocation or table-join algorithm, and no peer-reviewed seating-optimisation
work surfaced. Vendors treat it as proprietary; one markets "AI-optimized table assignment".

**Implication for scoping:** v1 should **not** attempt optimal seating. A deterministic,
explainable rule — smallest table that fits, prefer a single table over a combination, prefer
keeping large tables free while small ones remain — is defensible, testable, and overridable by the
host dragging a reservation. Optimisation is a later, separately-sold feature if it is ever worth
it.

---

## 5. Competitive landscape and pricing

Figures are mostly from vendor-run comparison blogs and conflict between sources; confirm before
quoting any of them.

| Product | Published / reported price | Notes |
|---|---|---|
| **Resos** | Free tier with core floor-plan tools; paid from **~$47/mo, no cover fees** | The relevant low-cost benchmark |
| **Tablein** | **€67/mo** for 50 reservations, then €0.67 per extra | Closest to a European SME price point |
| **Hostme** | from ~$109/mo | Markets AI table assignment, server rotation |
| **Yelp Guest Manager** | from ~$129/mo | — |
| **Eat App** | Free to 100 covers/mo. Paid figures **conflict badly**: one source $249/$399/$899, another $99/$199/$389 | Its own blog is a source, so self-reported |
| **OpenTable** | ~$149 / $299 / $499 per month **plus $1.00–$1.50 per network cover** | Not published on their own site as of Aug 2026 |
| **Resy** | from ~$249/mo (ResyOS); or $289 / $459 | Sources disagree |
| **Tock** | $289/mo + 3% on prepayments; $459/mo + 2% | Prepayment model is notable |
| **SevenRooms** | Custom only | — |

**Two commercial reads.** First, the per-cover fee is what makes OpenTable expensive at volume and
is also what buys the restaurant *demand* — Calendra would be selling software, not a diner
network, so it competes with Resos and Tablein, not OpenTable. Second, **Tock charging a percentage
on prepayments is directly relevant**: Calendra already has deposits and Casys on the roadmap, and
a reservation deposit is the proven answer to restaurant no-shows.

**Not researched:** the North Macedonian / regional restaurant booking market. No local competitor
search was run, since this vertical is parked. Do that before committing.

---

## 6. What Calendra reuses, and what is genuinely new

This is the part worth reading before the dental work starts, because it shows which foundations
are shared.

| Capability | Status |
|---|---|
| Customer identity, history, contact | ♻️ **Reused** — [[Customer-Entity-Design]] serves this unchanged. A diner is a customer |
| SMS confirmations and reminders | ♻️ **Reused** — the template system takes a new template |
| Deposits / prepayment | ♻️ **Reused** — [[Deposits-and-Payments]] and Casys apply directly, and are the no-show answer |
| Cancellation windows and penalties | ♻️ **Reused**, likely with different thresholds |
| Public booking page, OTP, three languages | ♻️ **Reused** — party size replaces service in the first step |
| Audit log, tenancy, roles, entitlements | ♻️ **Reused** |
| Business hours | ⚠️ **Extended** — needs named shifts/dayparts, not one open-close pair per day |
| Availability engine | 🆕 **New engine.** Different resource, capacity-aware, multi-resource, pacing-capped |
| Floor plan + tables + sections | 🆕 New, but a settled pattern (§3) |
| Table combinations | 🆕 New, and the hardest correctness surface |
| Turn times | 🆕 New — replaces service duration, varies by party size and daypart |
| Pacing | 🆕 New — a throughput constraint Calendra has no concept of |
| Waitlist | 🆕 New |
| Walk-ins / live floor view | 🆕 New |

> **The honest summary: roughly half the module is already built.** Everything about *who booked,
> telling them, charging them and gating it* is reused. What is new is concentrated in one place —
> the availability engine and the resource model behind it.

---

## 7. The schema collision — `Booking` assumes staff and a service

Verified in `packages/db/prisma/schema.prisma`:

```prisma
model Booking {
  staffId   String @map("staff_id")    // required
  serviceId String @map("service_id")  // required
  …
}
```

A restaurant reservation has **no staff member and no service.** It has a party size. Three ways
out:

| Option | How | Verdict |
|---|---|---|
| **A — Synthetic rows** | Each restaurant gets a dummy staff member ("Floor") and services named "Table for 2", "Table for 4"… | Cheapest, and corrupts the model. Party size is a number, not a catalogue entry; the slot-granularity rule would derive the grid from a fake service duration. **Rejected** |
| **B — Make them nullable** | `staffId`/`serviceId` become optional; a `Reservation` sibling table holds party size, table assignment and turn time | Honest. Costs a migration and an audit of every query that assumes both are present. **Recommended** |
| **C — Separate booking table per vertical** | `Reservation` entirely independent of `Booking` | Cleanest in isolation; duplicates cancellation, deposits, reminders, audit and the customer link. **Rejected** — it is how you end up with two products |

**Option B is the decision this brief most wants recorded**, because it affects the dental module
too: a dental appointment *does* have staff and a service, but the records modules will want
`Booking` to carry optional per-vertical detail in the same way. Deciding B once, now, keeps
`Booking` as the single hub [[Data-Model]] already calls it.

**This is an ADR, not a ticket.** It changes nullability on the schema's busiest model.

---

## 8. Scope sketch — "Restaurant v1"

**In:** floor plan editor (rooms, sections, tables with shape/size/x/y/rotation, draft vs
published); table capacity min/max; approved table combinations; turn times by party size and
daypart; pacing caps per interval; a table-availability engine honouring all three constraints;
public booking by party size; live floor view with occupied/free state, walk-ins and
drag-to-seat; reservation deposits via the existing Casys path.

**Out of v1:** waitlist with holds; optimal/AI seating; server rotation and section assignment;
POS integration; menus, pre-orders and ticketed events; multi-venue groups; diner-network demand.

**The differentiator is the same as dental:** Calendra would arrive with booking, OTP, deposits,
reminders, penalties and three languages already working, and add the floor. Resos and Tablein
arrive as foreign-language point solutions. **mk/en/sq is a real edge in a hospitality market.**

---

## 9. Risks and open questions

| Risk | Note |
|---|---|
| **New availability engine** | The single largest cost. It must not be grafted onto the existing one — [[Availability-Engine]] is correct for appointments and should stay that way |
| **`Booking` nullability** | §7 option B touches the busiest model in the schema; every query assuming `staffId`/`serviceId` needs auditing |
| **Pacing is invisible to users** | "The table is free but you cannot book it" needs careful copy, or it reads as a bug |
| **Floor-plan UI is heavyweight** | A canvas editor with drag, rotate, undo and a draft state is a large frontend piece, on top of the half-finished Night Shift redesign |
| **Live floor view implies realtime** | Two hosts on two tablets need to see the same floor. Calendra has no realtime layer, and [[System-Architecture]] already flags in-process state as a single-instance assumption |
| **Market unresearched** | No regional competitor analysis was done (§5) |
| **Priority** | Owner has marked this low. It should not displace dental, Casys, or the launch blockers |

**Open questions**

1. Is there a named restaurant prospect, or is this exploratory? It decides whether §7's ADR is
   urgent or merely eventual.
2. Does v1 need the live floor view, or is the floor plan only a *configuration* surface for
   availability at first? Dropping the live view removes the realtime problem entirely and roughly
   halves the module.
3. Are deposits the no-show answer here, as Tock's model suggests, or will MK restaurants refuse
   to ask diners to prepay?
4. Does the restaurant want a public booking page on Calendra's marketplace, or only a widget for
   its own site?

## 10. Proposed backlog rows

Added to [[Backlog]] as the *restaurant table booking* epic, all **P3 and explicitly parked** at
the owner's instruction. IDs **FEAT-49 → FEAT-58**, plus **DISC-24** for the §7 collision.

## Sources

Domain and table management:
[OpenTable table management](https://www.opentable.com/restaurant-solutions/products/table-management/) ·
[Resy turn times and flexible seating](https://helpdesk.resy.com/how-to-setup-flexible-seating-to-maximize-covers-BkL3bvQLO) ·
[Reservation system design: combinations, turn times, waitlists](https://prachub.com/resources/restaurant-reservation-system-design-table-combinations-turn-times-and-waitlists) ·
[Managing reservations: no-shows, pacing, turns](https://misekit.com/en/resources/how-to-manage-reservations-efficiently) ·
[Table-turn](https://en.wikipedia.org/wiki/Table-turn) ·
[Table management system guide](https://10seat.com/blog/restaurant-table-management-system/) ·
[Floor plan for maximum covers](https://www.reseat.com.au/blog/restaurant-floor-plan-management)

Floor plan implementations:
[Resos visual table planner](https://resos.com/feature/visual-restaurant-table-plan/) ·
[Resos floor plan setup](https://resos.com/support/floor-plan-setup-and-walkthrough/) ·
[Wix Restaurants floor plan](https://support.wix.com/en/article/wix-restaurants-creating-a-restaurant-floor-plan) ·
[Square sections](https://squareup.com/help/us/en/article/6427) ·
[Odoo floors and tables](https://www.odoo.com/documentation/latest/applications/sales/point_of_sale/restaurant/floors_tables.html) ·
[ClubSpot tables and floor plans](https://help.theclubspot.com/en/articles/4858176) ·
[Maitre'D floor plans builder](https://intercom.help/maitred-virtuo/en/articles/14222764-floor-plans-builder) ·
[SevenRooms floor plan](https://sevenrooms.com/blog/restaurant-floor-plan/)

Pricing (third-party comparisons; figures conflict):
[Eat App — online reservation systems pricing compared](https://restaurant.eatapp.co/blog/online-restaurant-reservation-systems) ·
[Eat App — best reservation software US](https://restaurant.eatapp.co/blog/best-restaurant-reservation-software-apps-in-united-states-2026) ·
[Restaurant booking system — table management](https://restaurantbookingsystem.com/best/table-management-software/) ·
[Table management guide 2026](https://restaurantstables.com/blog/restaurant-table-management-software-guide.html)

## Related

[[Vertical-Records-Modules-Research]] · [[Customer-Entity-Design]] · [[Availability-Engine]] ·
[[ADR-0001-Slot-Fit-Check]] · [[ADR-0002-Slot-Granularity]] · [[Deposits-and-Payments]] ·
[[Data-Model]] · [[Backlog]]
