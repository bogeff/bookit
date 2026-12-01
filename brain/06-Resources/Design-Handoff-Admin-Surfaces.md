---
title: Design Handoff — Admin Surfaces
type: resource
status: active
created: 2026-12-01
updated: 2026-12-01
tags: [design, handoff, web, portal, redesign]
source:
  - apps/web/src/app/(internal)/internal
  - apps/web/src/app/(client)/client
  - apps/web/src/app/profile
  - apps/web/src/components/Sidebar.tsx
  - apps/web/src/components/Header.tsx
  - apps/web/src/contexts/LanguageContext.tsx
  - apps/web/src/lib/theme.ts
  - packages/config/src/modules.ts
related:
  - "[[Theming-and-Design-Tokens]]"
  - "[[Roles-and-Permissions]]"
  - "[[ADR-0007-Shared-Portal-Chrome]]"
  - "[[ADR-0013-Modules-Are-The-Unit-Of-Sale]]"
  - "[[Backlog]]"
---

# Design Handoff — Admin Surfaces

**Product:** Calendra — a multi-tenant appointment-booking SaaS for North Macedonia.
**Audience:** external product/UI designers.
**Scope:** every authenticated admin screen in the two portals — the **internal** (platform
operator) portal and the **client** (business owner) portal. The public marketing site and the
customer booking flow are **out of scope**: they were redesigned in 2026 and ship already.

Every screen below was read in the source on 2026-12-01. Line counts are the current files.
Where this document says a thing is missing, broken or unreachable, that was verified in the
code, not assumed.

---

## 0. How to read this

Each screen is one block:

| Field | Meaning |
|---|---|
| **Route** | The URL. `[id]` is a UUID. |
| **Who** | Which of the five roles can open it. |
| **Source** | The file, so a developer can answer a question about it. |
| **Purpose** | One sentence. |
| **On screen** | Every region, column and field the page renders today. |
| **Actions** | What the user can do, and what it opens. |
| **States** | Loading / empty / error / warning variants that must be designed. |
| **Responsive** | What the page does today at narrow widths. |
| **Redesign notes** | Known problems, and the decisions we want from you. |

Screens are numbered **IN-nn** (internal) and **CL-nn** (client) so feedback can cite them.

---

## 1. Scope at a glance

| | Screens to design | Modals / overlays | Size of what exists |
|---|---|---|---|
| **Internal portal** | 11 | 12 | ~7,500 lines of UI |
| **Client portal** | 13 | 8 | ~8,900 lines of UI |
| **Shared chrome** | 2 (sidebar, header) | 6 | rendered by **both** portals — one design, not two |
| **Out of scope** | public site, business page, booking flow, login/signup | — | already redesigned |

Three of the 13 client screens are **"coming soon" placeholders** today (campaigns, documents,
client payouts). We want them designed properly, because they are in the live navigation and a
business owner clicks them.

---

## 2. The two portals

| | Internal portal | Client portal |
|---|---|---|
| **Who uses it** | Calendra's own staff | the business owner and their front desk |
| **URL root** | `/internal` | `/client` |
| **Roles** | `internalAdmin`, `internalManager` | `clientAdmin`, `clientManager` |
| **Job** | approve businesses, watch the platform, bill, configure | run the diary, the staff, the services, the public profile |
| **Current look** | shell redesigned (dark-capable), pages still the old light style | entirely the old light style |
| **Data scope** | all businesses | exactly one business (hard tenant isolation) |

They **share one sidebar component and one header component** — a deliberate decision
([[ADR-0007-Shared-Portal-Chrome]]), because an operator can "log in as" a client and must not be
dropped into a different-looking chrome mid-session. **Design the chrome once.** The two portals
may differ in nav contents, not in chrome design.

`/profile` is a third case: one page, reachable by every logged-in role, which picks its sidebar
from the user's role at runtime.

---

## 3. Navigation — the information architecture you inherit

This is what the sidebar renders today. Indented rows are collapsible sub-items.

### Internal portal

```
Dashboard                           /internal/dashboard
Businesses ▾                        (group)
  List of businesses                /internal/businesses
Reservations                        /internal/appointments
Subscriptions                       /internal/subscriptions
Payouts                             /internal/payouts
Configuration ▾        (internalAdmin only)
  Email templates                   /internal/config
  Subscription models               /internal/config/subscription-models
  Homepage                          /internal/config/homepage
  Notifications                     /internal/config/notifications
  Security                          /internal/config/security
─────
Activity log            (opens a drawer, not a page)
Collapse / expand
[user card: avatar, name, role]
```

Two nav items carry a **count badge** — Businesses (pending registrations) and Payouts (pending
payouts). In the collapsed icon rail the badge becomes a dot.

### Client portal

```
Dashboard                           /client/dashboard
My business ▾                       (group)
  Business profile                  /client/business/profile
  Employees                         /client/business/employees      ⚠
  List of appointments              /client/business/appointments
  Promotional campaigns             /client/business/campaigns       (placeholder)
Schedule                            /client/schedule
Finance ▾                           (group)
  Payouts                           /client/payouts                  (placeholder)
  Billing & subscription            /client/finance/billing
Configuration ▾                     (group)                          ⚠
  Availability                      /client/config/availability      ⚠
  Services                          /client/config/services          ⚠
  Documents                         /client/config/documents         (placeholder)
─────
Activity log            (opens a drawer)
Collapse / expand
[header avatar menu: Profile, Logout]
```

**The ⚠ marks a live setup-warning system.** An amber triangle appears beside a nav label when the
business has no working hours, no active staff or no services; it propagates up to the parent group
and becomes an amber dot on the icon in the collapsed rail. Keep a first-run "your business is not
ready yet" signal in the nav — it is how a new owner finds the three things they must do.

> **Finding — the client nav is not role-aware.** `clientManager` sees every item `clientAdmin`
> sees, including Billing and the whole Configuration group, although the API refuses most of
> those writes (§5.2). The code even declares an `isClientAdmin` flag and never uses it.
> **We want the redesign to decide what a `clientManager` sees** — hidden, or visible read-only.
> See §9, F-1.

---

## 4. The design system already in place

The public site and the portal **shell** run on a system called **"Night Shift"**. You are free to
evolve it, but it exists, it is implemented, and it is what the chrome looks like today.
Full reference: [[Theming-and-Design-Tokens]].

### 4.1 Colour

Semantic tokens, not raw hex. Every token has a light and a dark value, so **one class works in
both modes**. Abbreviated:

| Token | Role | Dark | Light |
|---|---|---|---|
| `bg` | page background | `#0D0B0C` | `#F7F4F3` |
| `surface` | cards, sidebar, dialogs | `#141112` | `#FFFFFF` |
| `well` | rows inset in a card | `#151213` | `#FAF7F6` |
| `field` | input background | `#0F0C0D` | `#FFFFFF` |
| `ink` / `ink-2` / `ink-3` | text, primary → quietest | `#F5F1F0` → `#BDB5B4` | `#1B1416` → `#574E50` |
| `line` | all borders, always with an alpha | white @ α | `rgb(43 22 26)` @ α |
| **`brand`** | **brand red — identical in both modes** | **`#E80819`** | **`#E80819`** |
| `accent` / `link` | red text / links | `#FF3B4A` / `#FF6B75` | `#E80819` / `#D00716` |
| `ok` / `warn` / `danger` | status text | `#7BE3B6` / `#F5C46B` / `#FF8A93` | `#16794A` / `#8F5B00` / `#C40414` |

Red glows, drop shadows and modal scrims each carry a **light-mode multiplier** (glow ×0.55,
shadow ×0.22, scrim ×0.55), so the dark design's depth does not become mud in light mode.

### 4.2 Type

| Family | Role |
|---|---|
| **Manrope** 400–800 | display and UI |
| **JetBrains Mono** 400–600 | times, numbers, table heads, eyebrow labels |

Both load **Latin + Cyrillic** subsets. **The client portal does not use them yet** — it is still
on the system stack. Unifying type across both portals is part of this job.

### 4.3 Breakpoints

The design's breakpoints are deliberately not Tailwind's defaults.

| Surface | Breakpoints |
|---|---|
| Public site | 860, 1100 |
| **Internal portal** | **700** (hides the breadcrumb root), **900** (sidebar stops being an off-canvas drawer), **1100** (the collapse choice starts being remembered) |
| **Client portal** | still Tailwind `lg` = **1024** for the same decisions |

The two portals must converge on one set. Sidebar widths today: internal **256px** expanded /
**76px** rail / **284px** drawer; client **288px** drawer / **64px** rail. Header is **64px**,
sticky, blurred.

### 4.4 Light and dark

- The portal has a **light default** and a dark palette already implemented in the chrome.
- **There is no theme toggle in the portal header yet, on purpose** — the pages inside are still
  light-only, and a toggle would show white cards on a black page. A test pins this.
- **Deliver both modes.** This redesign is what unlocks the toggle.

---

## 5. Non-negotiable constraints

### 5.1 Three languages, Cyrillic first

Every string is translated into **Macedonian (mk, default), English (en), Albanian (sq)** —
**933 keys per language** today. Consequences for design:

- **Macedonian is the longest.** "Контролна табла" for "Dashboard"; "Претплати" for
  "Subscriptions". Any fixed-width label, tab, chip or button will break. **Design with the
  Macedonian string, not the English one.**
- Cyrillic and Latin must both look right in the same type ramp.
- There is **no RTL** requirement.
- The language switcher lives in the header: a 3-way pill in the internal portal, flags in the
  client portal. Unify it.

### 5.2 The frontend never computes money or policy

Deposits, cancellation penalties, availability, totals — all server-side. The UI **displays what
the API returns**. Do not design a screen that implies the browser is calculating a price, and do
not design an interaction that needs a number the API does not send.

Role gating in the UI is **cosmetic**: the API is the security boundary. A hidden button is a UX
choice, never a protection. The real matrix:

| Capability | `clientAdmin` | `clientManager` |
|---|---|---|
| View profile, services, staff, appointments | ✅ | ✅ |
| **Edit** profile / services / staff / hours / deposits / closures | ✅ | ❌ |
| Create / edit / cancel appointments | ✅ | ✅ |
| Analytics & revenue | ✅ | ❌ |
| Calendar (iCal) sync | ✅ | ❌ |

> **`clientManager` runs the diary; `clientAdmin` runs the business.**

| Capability | `internalAdmin` | `internalManager` |
|---|---|---|
| Registrations, businesses, appointments, dashboard, payouts, subscriptions, notifications | ✅ | ✅ |
| **Impersonate a client user** | ✅ | ❌ |
| **Delete an audit-log entry** | ✅ | ❌ |
| **Platform config (the whole Configuration group)** | ✅ | ❌ |
| **Toggle / reset a business's 2FA** | ✅ | ❌ |

### 5.3 Locale and format

- Currency **MKD** ("ден."), thousands-separated, no decimals in lists.
- Timezone **Europe/Skopje**, always. A date on screen is the Macedonian local date.
- Dates `DD.MM.YYYY`; times 24-hour.
- Phones **E.164** (`+389XXXXXXXX`); forms accept `07XXXXXXX` and normalise.
- IDs are UUIDs and never appear in UI copy.

### 5.4 The platform is becoming modular — design for it

Calendra is moving to **modules as the unit of sale** ([[ADR-0013-Modules-Are-The-Unit-Of-Sale]]).
Reservations is the always-on base; a vertical module — the first is **dental records**, with a
per-patient tooth chart — is bought separately and **grants feature keys** the server enforces. A
module can contribute its own navigation; the dental module declares `/client/patients`.

This needs design that does not exist yet:

1. **A nav that grows.** Modules add sections. The sidebar must hold a vertical's pages without
   becoming a list of twenty links.
2. **The not-entitled state.** What a business sees for a module it has not bought — hidden, or
   visible-and-locked with an upsell. A product decision we want your recommendation on.
3. **A module catalogue / "turn this on" surface**, probably beside Billing.
4. **The operator side** — how internal staff grant a module to one business.

---

## 6. Internal portal screens

### IN-01 · Dashboard
- **Route** `/internal/dashboard` · **Who** both internal roles
- **Source** `app/(internal)/internal/dashboard/page.tsx` (417 lines)
- **Purpose** The operator's landing page: is anything waiting for me, and is the platform growing?
- **On screen**
  - **Booking-trend chart** (top, full width) — stacked bars, *manual* (red) vs *online* (indigo),
    a legend showing each as a % of total, a 4-way period switch (This week / This month / This
    year / All time), a hover tooltip per bar, thinned x-axis labels.
  - **Five stat cards**, each a link: Pending registrations (amber, plus a "needs review" chip
    when > 0), Approved businesses (emerald), Suspended (red), Total users (blue), Total bookings
    (red).
  - **Quick actions** card — four labelled links with counts: review pending, all businesses,
    manage payouts, view subscriptions.
  - **Platform health** card — two labelled progress bars: *active businesses*, *approval rate*.
  - **Invite card** — a red gradient promo tile whose button opens the invite modal.
- **Actions** change the chart period; open a stat (deep-links the businesses list with the status
  filter pre-applied); invite a business (→ M-02).
- **States** the chart has a skeleton (8 pulsing bars); stat values render `0` before data arrives;
  **there is no error state at all** — a failed fetch shows zeros silently.
- **Responsive** stats 2-up on phones, 3-up at `sm`, 5-up at `lg`; the three bottom cards stack.
- **Redesign notes** The earlier spec asked for an **attention panel** (what needs me *now*) above
  the KPIs — we still want it: today a pending registration is one of five equal cards. The
  "Total users" card links to `#` (nothing). The chart skeleton uses random bar heights and causes
  a hydration mismatch — give it a deterministic skeleton.

### IN-02 · Businesses list
- **Route** `/internal/businesses` (`?status=`, `?subscriptionModelId=`, `?search=`, `?page=`)
- **Who** both internal roles · **Source** `businesses/page.tsx` (1,177 lines) — the largest screen
- **Purpose** The operator's main work surface: find a business, see its state, act on it.
- **On screen**
  - A result counter ("N businesses").
  - **Search** (auto-searching, debounced) · **Status** multi-select dropdown · **Subscription
    plan** dropdown (every plan, plus "No plan") · **Add a business** primary button.
  - **Table** — Business (logo or coloured initials, name, slug, plus an "onboarding complete"
    tick and a "2FA disabled" warning icon) · City · Owner · Status · Staff count · Bookings
    count · Total earnings · Subscription (plan name, or "trial ends in N days", or "No plan") ·
    row menu.
  - **Columns are user-resizable by dragging, and the widths persist** in local storage.
  - **Row menu** (⋮) — View · Login as · Reset password · Approve *(if not approved)* ·
    Suspend *(if not suspended)*.
  - **Pagination** — numbered buttons, every page rendered.
- **Status vocabulary** `pending` · `approved` · `suspended` · `rejected`, each a coloured pill.
- **Actions** approve/suspend (→ M-03), reset password (→ M-04, which shows a generated password
  with a copy button), log in as (impersonation — drops the operator into the client portal behind
  a banner), open detail (IN-03), add a business (→ M-01).
- **States** loading (skeleton rows), empty, and a bottom-right toast stack (green success / red
  error).
- **Responsive** below `sm` the table becomes a **card list** (logo, name, status, staff and
  bookings counts).
- **Redesign notes** This page carries the most weight in the product and it shows: filters,
  resizable columns, two layouts and a five-item row menu grew one at a time. We want a **detail
  drawer** instead of a full-page jump for the common "look and act" case; a clear split between
  *reviewing a pending registration* and *managing a live business*; and pagination that survives
  500 businesses. Note **"Login as" is shown to `internalManager`, who may not impersonate** (F-2).

### IN-03 · Business detail / registration review
- **Route** `/internal/registrations/[id]` · **Who** both internal roles
- **Source** `registrations/[id]/page.tsx` + `EditBusinessForm.tsx` (1,402 lines)
- **Purpose** Everything about one business, editable by the operator, plus the approve/suspend
  decision.
- **On screen** a back link, then:
  - **Featured banner** (amber) when the business is promoted on the homepage.
  - **Title block** — "Business profile", submission date, owner name, and an **auto-save
    indicator** ("Saving…" / "Saved").
  - **Operator action row** — Log in as · Reset password · Approve · Suspend.
  - **2FA panel** — current state, Disable 2FA, Restart 2FA (both `internalAdmin`-only, each
    behind its own confirm).
  - **Logo** — upload, preview, and a "view public profile" link.
  - **Business info** — name, description (250-char counter).
  - **Address** — street, city (select from a fixed Macedonian city list), Google Maps URL.
  - **Contact** — business phone plus an optional second phone that can be added and removed,
    email, website.
  - **Legal** — EBMS (7 digits), EDBS (13 digits).
  - **Public profile** — the live URL, an "enable online reservations" switch, and an editable
    **slug** with validation.
  - **Social** — Facebook, Instagram, TikTok.
  - **Subscription** — current plan, monthly fee, start date, trial end, and a plan picker to
    assign or change it.
  - **Owner** — read-only rows: name, email, phone, registered date.
- **States** auto-save saving/saved; not-found ("Business not found or unable to load"); per-field
  validation; five confirm modals.
- **Redesign notes** One very long scrolling form that is simultaneously a *review* screen and an
  *edit* screen. We want them separated, or at least sectioned — a summary header carrying the
  decision, with the editable detail behind tabs or an anchored side-nav. The 2FA panel and the
  action row are the most dangerous controls on the platform and currently look like ordinary
  buttons.

### IN-04 · Reservations (all appointments)
- **Route** `/internal/appointments` (`?search=`, `?businessId=`, `?from=`, `?to=`, `?past=`)
- **Who** both internal roles · **Source** `appointments/page.tsx` (887 lines)
- **Purpose** Every appointment on the platform, searchable, with the operator able to reschedule
  or cancel one.
- **On screen** a count line ("N results"), then **search by name or phone**, a **business** filter
  (itself a searchable dropdown), **date from / to** pickers with a Clear, and a table: Customer
  (name, phone) · At (date & time) · Service (plus "with {staff}") · Price · Booked on · Status ·
  row menu (Edit / Cancel).
- **States** loading; empty — **"No appointments found"** with a "try showing past appointments"
  hint, which is the only discoverable path to the `past` filter.
- **Responsive** card list below `sm`.
- **Actions**
  - **Edit modal** — customer (read-only), phone (read-only), date, time, notes.
  - **Cancel modal** — confirm, a **"Send SMS notification to customer"** switch (on by default)
    and a free-text message box.
- **Redesign notes** The `past` filter should be a visible control, not a hint in an empty state.
  The cancel modal's message box is accepted by the API and **thrown away** — either design it as
  a real custom message or remove it. The edit modal cannot change service, staff or duration, and
  has no SMS switch although rescheduling can text the customer.

### IN-05 · Subscriptions
- **Route** `/internal/subscriptions` · **Who** both internal roles
- **Source** `subscriptions/page.tsx` (335 lines)
- **Purpose** Who is on which plan, and what it is worth per month.
- **On screen** three **summary cards**, a **status tab row** (All / Active / Trial / Cancelled), a
  **"Manage models"** link across to IN-08, and a table: Business · Plan · Status · Start date ·
  Next billing · Monthly fee (right-aligned) · Notes.
- **States** loading; empty ("No subscriptions found", with the page description as a hint).
- **Responsive** card list below `sm` (plan, monthly fee, next billing).
- **Redesign notes** Read-only today — a plan can only be changed from IN-03. Decide whether that
  belongs here. Revenue (MRR, trial conversions) is the obvious missing summary.

### IN-06 · Payouts
- **Route** `/internal/payouts` · **Who** both internal roles
- **Source** `payouts/page.tsx` (574 lines)
- **Purpose** Record what Calendra owes each business — the deposits it collected, minus the
  subscription fee — and mark it sent.
- **On screen** title and description, an **Add payout** primary button, and a table: Business ·
  Period · Deposits collected · Subscription fee · Sent · Status (`completed` / `pending` pill) ·
  Date · Notes.
- **Add-payout modal** — business select (approved businesses only), period from/to, then an
  **auto-calculated deposits figure for that business and period** (fetched; shows "calculating…"
  and a note that it was computed), an editable deposits field, a subscription-fee field, a
  computed **"amount to send"** row, and optional notes.
- **States** loading ("Loading…"); empty ("No payouts yet" plus a description); modal loading.
- **Redesign notes** The money maths is server-side and stays there. We want **bulk
  mark-as-paid** (it does not exist), a clearer period picker, and a visual distinction between
  *owed* and *sent*. This is also the natural home for a payout receipt or export.

### IN-07 · Configuration → Email templates
- **Route** `/internal/config` · **Who** `internalAdmin`
- **Source** `config/page.tsx` (471 lines)
- **Purpose** The emails Calendra sends to businesses.
- **On screen** breadcrumb, title, description, a **New template** button, and a table: Name ·
  Type · Subject · Updated · row actions (Edit / Delete). A set of seed templates ships.
- **Editor modal** — template name, template type (select), email subject, email body (textarea),
  and a hint listing the available variables (`{{owner_name}}`, `{{business_name}}`,
  `{{registration_link}}`).
- **Preview modal** — renders the template, with an Edit button.
- **States** empty ("No templates yet" + "add your first"); saving ("Saving…").
- **Redesign notes** The body is a bare textarea with variables typed by hand. A variable
  **chip/insert** affordance and a side-by-side preview are the two things worth designing. Note
  this is the *email* channel only: the eight SMS templates (in three languages) are editable
  nowhere in the UI — if they should be, that is a new screen.

### IN-08 · Configuration → Subscription models
- **Route** `/internal/config/subscription-models` · **Who** `internalAdmin`
- **Source** `config/subscription-models/page.tsx` (1,127 lines)
- **Purpose** Define the plans: price, discounts, trial, features, order, and which one is featured.
- **On screen** **Export** and **Import** buttons, an **Add model** button, and a card grid *and* a
  table of the plans. Each shows name, monthly price (in "denars"), a discount badge, annual
  discount, trial days, expiry date, the feature list, a **"Most popular"** badge on at most one
  plan, and Edit / Delete. **Rows are drag-to-reorder**, with a "Saving order…" indicator, and the
  order drives the public pricing section.
- **Editor modal** — a "Most popular" switch (noting only one plan can be featured), name, monthly
  price (0 = free, with a "displayed as free" confirmation), discount %, **annual discount %**
  (with a live "= X/mo annual" calculation), trial days, expiry date, a **features textarea** (one
  per line), and a **live price preview**.
- **States** toasts; empty ("No models yet"); delete confirm; an import result toast
  ("N model(s) imported, M failed").
- **Redesign notes** This is the screen **the module layer will change most** (§5.4): a plan will
  be built from modules, not from free-text feature lines. Design it knowing a plan becomes
  *base + modules + metered add-ons*. Also, the card grid and the table show the same data twice —
  pick one. The public pricing cards are already redesigned; keep this editor visually honest
  about what the customer will see.

### IN-09 · Configuration → Homepage
- **Route** `/internal/config/homepage` · **Who** `internalAdmin`
- **Source** `config/homepage/page.tsx` (144 lines)
- **Purpose** Three switches controlling the public homepage.
- **On screen** breadcrumb, then three labelled rows with description text: **Show pricing
  section**, **Show search & businesses**, **Max businesses shown** (a number).
- **States** auto-save — "Saving…" then "Auto-saved {time}".
- **Redesign notes** The smallest screen in the product, and a good test of the settings pattern:
  whatever row / switch / auto-save treatment you design here is the one used on IN-10, IN-11 and
  CL-07.

### IN-10 · Configuration → Notifications
- **Route** `/internal/config/notifications` · **Who** `internalAdmin`
- **Source** `config/notifications/page.tsx` (435 lines)
- **Purpose** Send an in-app notification to clients, and see what was sent and who read it.
- **On screen** a **Send notification** button and a list of sent notifications — message, target,
  expiry date, a **"Seen by"** hover panel listing the readers, a View action, and delete.
- **Compose modal** — message (textarea), a **target** radio (All clients / Specific client), a
  business select when "specific", and an optional expiry date.
- **States** empty ("No notifications sent yet").
- **Redesign notes** Read receipts are the interesting data here and they hide in a tooltip. A sent
  notification wants a read count and a status (live / expired) on the row itself.

### IN-11 · Configuration → Security
- **Route** `/internal/config/security` · **Who** `internalAdmin`
- **Source** `config/security/page.tsx` (154 lines)
- **Purpose** Platform-wide 2FA policy.
- **On screen** breadcrumb, and one card: a **Two-factor authentication** heading, a description, a
  **trusted-device duration** number field (days, 1–365) with a hint explaining what it does, and a
  **Save changes** button.
- **Redesign notes** Explicit save here, auto-save on IN-09 — an inconsistency the user can see.
  Pick one rule for settings screens. Further platform policy (session length, password rules, IP
  allow-lists) will land here, so design the card as one of several.

### Internal modals and overlays

| ID | Modal | Opened from |
|---|---|---|
| **M-01** | **Add a business** — a two-section form (owner: first/last name, phone, password; business: name, address, city, EBMS, EDBS, phone, email, logo drop-zone) with a success state ("Business added!", auto-approved, with a View link) | IN-02 |
| **M-02** | **Invite a business** — owner name (optional), business name, business email; success state with "send another" | IN-01, IN-02, ⌘K |
| **M-03** | **Confirm status change** — approve / suspend, naming the business, destructive styling for suspend | IN-02, IN-03 |
| **M-04** | **Password reset result** — the generated password with a copy button and a "Copied!" confirmation | IN-02, IN-03 |
| **M-05** | **Edit appointment** | IN-04 |
| **M-06** | **Cancel appointment** — confirm + SMS switch + message | IN-04 |
| **M-07** | **Add payout** | IN-06 |
| **M-08 / M-09** | **Template editor** / **template preview** | IN-07 |
| **M-10** | **Send notification** | IN-10 |
| **M-11** | **Subscription-model editor** + delete confirm | IN-08 |
| **M-12** | **Disable 2FA** / **Restart 2FA** confirms | IN-03 |

---

## 7. Client portal screens

### CL-01 · Dashboard
- **Route** `/client/dashboard` · **Who** `clientAdmin` (their landing page; `clientManager` lands
  on the Schedule but can still open this)
- **Source** `client/dashboard/page.tsx` (949 lines)
- **Purpose** The owner's morning view: today, the week ahead, and the money.
- **On screen**
  - **Admin-notification banners** at the top — dismissible, sent from IN-10.
  - A **"Today" hero panel** (dark, indigo) — four figures: bookings count, earnings, deposits
    collected, average value, each with a **↑/↓ % vs yesterday** trend.
  - **Upcoming week** strip — seven day tiles with a booking count each, and a "view schedule" link.
  - **Today's appointments** list — time, customer, service, staff; empty state "No appointments
    today" with an **+ Add appointment** call to action.
  - **Bookings & earnings** — two period cards (This month / This year), each with count, earnings,
    average value and a trend against the previous period.
  - **Deposits collected** — two period cards.
  - **Earnings chart** — an SVG line/area chart of earnings and deposits with a hover readout.
  - **Top services** — a ranked list with share percentages on a 5-colour ramp.
  - A **+ Add appointment** button and a **Schedule** link in the page header.
- **States** loading; "No data yet" per panel; notification banners present or absent.
- **Redesign notes** Six stacked sections of cards in three different card treatments, and the
  number an owner cares about most (today's takings) competes with the year's. We want a clear
  **primary / secondary** hierarchy and one card system. `clientManager` can open this page but is
  not entitled to the analytics behind it — decide what they see.

### CL-02 · Schedule (the diary)
- **Route** `/client/schedule` · **Who** both client roles — **`clientManager`'s landing page**
- **Source** `client/schedule/page.tsx` (1,124 lines)
- **Purpose** The working calendar. This is the screen the front desk lives in all day.
- **On screen**
  - **Staff filter chips** — one per staff member, each with its own colour, toggleable.
  - Week navigation: ◀ · **Today** · ▶.
  - A **week grid**: seven day columns × hourly rows. The hour range comes from the business's real
    opening hours (08:00–20:00 default) and the **row height adapts** when the day is short.
    Today's column is tinted; non-working days are marked.
  - **Appointment blocks** positioned by time and duration, coloured by staff, laid out to handle
    overlaps, showing customer, service and time.
  - Clicking an empty cell opens the **new-appointment** modal pre-filled with that slot.
  - **Multi-select** — selected appointments raise a floating bar ("N selected") with a bulk
    **Cancel appointments** action.
- **Actions** create, edit, **drag to move**, cancel, bulk cancel (with an SMS switch and an
  optional message), and a detail popover on click.
- **States** loading spinner; a full-page **"All employees are inactive"** state with an
  explanation — the diary cannot render without staff; day closed; blocked/vacation periods.
- **Responsive** the week grid is the hardest thing in the product to fit on a phone, and today it
  simply gets narrow. **A phone design for this screen is a priority deliverable** — the front
  desk uses a phone.
- **Redesign notes** There is **no day view and no month view**, only the week. Decide the view
  set. The drag-to-move path sends no SMS and asks nothing. Staff colours are a fixed 6-colour
  palette that repeats on the 7th member.

### CL-03 · List of appointments
- **Route** `/client/business/appointments` · **Who** both client roles
- **Source** `client/business/appointments/page.tsx` (1,123 lines)
- **Purpose** The tabular view of the same appointments: search, scan, edit in place.
- **On screen** a count line, a **search by code** field, an **+ Add appointment** button, and a
  table: Customer · Appointment on · Service · Price · Confirmed on · Status · row menu.
  **Rows are editable inline** — the row becomes fields (customer, phone, date picker, time select,
  service select, staff select) with save and cancel icons.
- **Actions** inline edit; modal edit; cancel (confirm + SMS switch + message); **recurring
  appointments** (the add modal carries a repeat rule).
- **States** loading; empty; "closed on this day" and "date blocked by vacation/closure" warnings
  inside the form; per-field validation.
- **Responsive** card list below `sm`, with the same row menu.
- **Redesign notes** Inline row editing and a modal doing the same job is one pattern too many.
  Decide which survives.

### CL-04 · Bookings
- **Route** `/client/business/bookings` · **Who** both client roles
- **Source** `client/business/bookings/page.tsx` (811 lines)
- **Purpose** Near-identical to CL-03, but money-oriented: the columns are Customer · Service ·
  Booked on · Status · **Deposit** · **For payment**.
- **Status vocabulary** Confirmed (green) · Cancelled (red) · No show (orange) · Done (grey).
- **Reachable from** the dashboard and the onboarding guide — **but not from the sidebar.**
- **Redesign notes** **F-3 — CL-03 and CL-04 are two generations of the same screen**, both live,
  with duplicated code and overlapping jobs, and only one of them is in the navigation. The
  redesign must resolve them into one screen — most likely one table with a money/diary column
  set, or tabs. This is the clearest piece of IA debt in the client portal.

### CL-05 · Employees
- **Route** `/client/business/employees` · **Who** both client roles (editing is `clientAdmin`)
- **Source** `client/business/employees/page.tsx` (452 lines)
- **Purpose** The staff list, and what each person can do.
- **On screen** an **Add employee** button and a card per employee — avatar (photo or coloured
  initials), name, a **🔒 Private** marker when they are hidden from the public profile, the number
  of assigned services, and an edit affordance.
- **Editor modal** — photo upload, first name, last name, phone, **assigned services**
  (multi-select against the service list), an **Active** switch, and a **Show on public profile**
  switch.
- **States** empty ("No employees yet"); an **amber warning panel** when every employee is
  inactive, explaining that the diary and online booking will not work.
- **Redesign notes** The per-staff **working-hours override** (a date on which this person works
  different hours) exists in the API and in an **unreachable** page — see F-4. It belongs here.

### CL-06 · Business profile
- **Route** `/client/business/profile` · **Who** both client roles (editing is `clientAdmin`)
- **Source** `client/business/profile/page.tsx` (679 lines)
- **Purpose** Everything the public sees, edited by the owner. The client-side twin of IN-03.
- **On screen** an auto-save indicator, then **logo** (upload plus a public-profile preview link),
  **business info** (name, 30-char limit; description, 250-char counter), **address** (street, city
  select, Google Maps URL), **contact** (phone plus an optional second phone, email, website),
  **public profile** (the live URL, an "enable online reservations" switch, an editable slug with
  validation), **social links** (Facebook, Instagram, TikTok), and **calendar sync** — an iCal URL
  field with an import action and a success toast ("Synced (N imported)").
- **States** auto-save saving/saved; toast; validation; slug conflict.
- **Redesign notes** The same long-form problem as IN-03 — and the two screens edit the same record
  with different layouts, so they should share one. Calendar sync is a technical feature sitting at
  the bottom of a marketing-profile form; it probably belongs in Configuration.

### CL-07 · Availability
- **Route** `/client/config/availability` · **Who** `clientAdmin`
- **Source** `client/config/availability/page.tsx` (491 lines)
- **Purpose** When the business is open, and when it is not.
- **On screen**
  - **Working hours** — a row per weekday with open and close times, a **closed** toggle, and a
    **"copy to all days"** action.
  - **Booking rules** — a **"no double booking"** switch.
  - **Blocked periods** — an add form (start date, end date, an optional public message with a
    default) and a list of existing closures, marked **(expired)** when past, each removable.
- **States** auto-save; an **amber warning** when no day is open; empty ("No blocked periods").
- **Redesign notes** **Breaks — a mid-day closure such as lunch — are supported by the availability
  engine and by the API, and have no reachable UI** (F-4). They belong on this screen. A calendar
  overview of closures would beat the list.

### CL-08 · Services
- **Route** `/client/config/services` · **Who** `clientAdmin`
- **Source** `client/config/services/page.tsx` (863 lines)
- **Purpose** The catalogue: what the business sells, for how much, for how long, with what deposit.
- **On screen** an **Add service** button, a **drag-to-reorder** list, and a card per service:
  name, price (or **"On request"**), duration, deposit (as the resolved amount), the custom-slot
  count, an **Inactive** marker, a "no staff assigned" warning, and Edit / Delete.
- **Editor** — a **three-step wizard**:
  1. **Details** — title, description, **staff assignment** (with a hint)
  2. **Pricing** — a "show pricing" switch, price (MKD), and a **no-show deposit** block (fixed
     amount or percentage, with a live "= N ден." calculation)
  3. **Duration** — duration in minutes (optional; blank means no fixed duration) and **custom
     slots** (named windows, e.g. "After 9am"), addable and removable
- **States** empty ("No services yet"); delete confirm; per-step validation.
- **Redesign notes** Two rules make this screen load-bearing: **slot granularity for the whole
  business is the shortest active service's duration**, and **a slot is bookable only if the whole
  service fits before the next blocker**. So a duration set here changes the public booking grid
  for everything. The wizard never says so. Surfacing that consequence is a design problem worth
  solving.

### CL-09 · Billing & subscription
- **Route** `/client/finance/billing` · **Who** `clientAdmin`
- **Source** `client/finance/billing/page.tsx` (374 lines)
- **Purpose** What the business pays Calendra, and how to change it.
- **On screen** a **current-plan panel** (plan name or "Free plan", monthly fee, start date, trial
  end, status, and a **"trial ends in N days"** callout), then **Available plans** as pricing cards
  — each with name, price, trial length, a **Current plan** badge, and an **Upgrade today /
  Downgrade / Select plan** button depending on the comparison.
- **States** "No subscription assigned"; a confirm modal on a plan change.
- **Redesign notes** This is where **modules** will be bought (§5.4) — it must become a plan *and*
  add-ons surface, with a module catalogue, prices, what is enabled, and an invoice history (there
  is none). There is no payment step in this flow yet; a Macedonian card processor (Casys) is
  planned.

### CL-10 · Profile (shared)
- **Route** `/profile` · **Who** every logged-in role
- **Source** `app/profile/page.tsx` (530 lines)
- **Purpose** The user's own account.
- **On screen** an **avatar** with click-to-change, an **edit profile** card (first name, last
  name, email) with an auto-save indicator, a **change password** card (new password plus confirm,
  noting that leaving it blank keeps the current one), and a **two-factor authentication** card
  with four distinct states:
  1. configured and **locked** ("contact the administrator to change this")
  2. **disabled by an administrator**, with an explanation
  3. not set up, with a **Set up 2FA** button
  4. mid-setup — a QR code and a **6-digit code** entry
- **Redesign notes** The 2FA card's four states are the most state-heavy component in the portal
  and need designing explicitly. This page renders a sidebar chosen by role, so it must look right
  inside both portals.

### CL-11 · Promotional campaigns · CL-12 · Documents · CL-13 · Payouts (client)
- **Routes** `/client/business/campaigns` · `/client/config/documents` · `/client/payouts`
- **Who** both client roles / `clientAdmin`
- **Today** all three are identical **"Coming soon"** placeholders — an icon, a heading and a line
  of copy — and all three are **live navigation items**.
- **What they are meant to be**
  - **Campaigns** — promotions the business runs (discounts, featured placement).
  - **Documents** — files the business stores (consents, contracts; the dental module will add
    per-patient records).
  - **Payouts** — the client side of IN-06: what Calendra owes this business, and what has been sent.
- **Redesign notes** Design the placeholder treatment properly — a nav item that leads nowhere is
  worse than no nav item — and give us a first-cut layout for each. Payouts is the best specified,
  because IN-06 already defines the data.

### Client modals and overlays

| ID | Modal | Opened from |
|---|---|---|
| **M-20** | **New / edit appointment** — date, time, customer name, phone, service, staff ("any available"), notes, recurrence | CL-01, CL-02, CL-03, CL-04 |
| **M-21** | **Cancel appointment(s)** — confirm, SMS switch, message; plus a bulk variant | CL-02, CL-03, CL-04 |
| **M-22** | **Appointment detail popover** | CL-02 |
| **M-23** | **Employee editor** | CL-05 |
| **M-24** | **Service wizard** (3 steps) + delete confirm | CL-08 |
| **M-25** | **Plan change confirm** | CL-09 |
| **M-26** | **2FA setup** (QR + 6-digit code) | CL-10 |
| **M-27** | **Blocked period** add form (inline, not a modal) | CL-07 |

---

## 8. Shared chrome and overlays

Rendered by **both** portals. One design each.

### Sidebar
256px expanded · a **76px icon rail** (user-toggleable, remembered above 1100px, forced between
900–1099px) · a **284px off-canvas drawer with a scrim** below 900px. The active item sits on a red
tint with a **3px glowing bar** on the sidebar's edge. Count badges become dots in the rail.
Contains: the nav tree, a search row (internal only, opens ⌘K), the setup-warning icons, an
activity-log trigger, a collapse toggle, and a user card (avatar, name, role).

### Header
64px, sticky, blurred. Contains: the mobile menu button, a **breadcrumb**
(`Calendra / {page} / {subpage}` — the root hides below 700px), a search affordance, a
**notification bell** with an unread count and a dropdown (an icon per category, read/unread
styling, "View all" on the internal portal, an empty state), a **language switcher** (a 3-way pill
internal, flags client), and an avatar menu (Profile, Logout) with a "Logging out…" state.
**No theme toggle yet** — see §4.4.

### Command palette (⌘K) — internal only today
A searchable overlay: grouped commands, business search hits with tone chips, keyboard navigation,
and "No results for this search." **The client portal has no palette** — decide whether it should.

### Activity log drawer
A right-hand drawer opened from either sidebar: a search field and a list of audit entries (actor,
action, entity, timestamp), with a delete action per entry (`internalAdmin` only) behind a confirm.
Empty: "No activity recorded yet."
**Known defect to fix in the rebuild:** it keeps `role="dialog"` on its root even when closed — it
is translated off-screen rather than unmounted, so assistive technology is told a dialog is open
when it is not.

### Onboarding drawer — client portal
A persistent, collapsible setup guide for a new business: a step list with done / pending /
required markers, deep links into the pages that complete each step, an inline 2FA setup step, a
progress count, a dismissed state, a minimised bubble, and a **confetti "You're all set!"**
celebration. This is the first thing a new owner sees and deserves real attention.

### Ghost banner — impersonation
A 40px banner pinned above everything while an internal admin views a client's portal through
"Log in as": "You are viewing in client mode" + **Exit**. It offsets the sidebar and header. It
must be unmistakable — an operator acting on a live business while believing they are themselves is
the failure it prevents.

### Toasts, date picker, tooltip
A bottom-right toast stack (success / error), a custom date picker used by every form, and a hover
tooltip. All three are shared, and all three are still in the pre-redesign style.

### The shared UI package
`packages/ui` holds the primitives: `Avatar`, `Badge`, `Button`, `Drawer`, `Input`, `Modal`,
`TimeSlotGrid`, and a new `ToothSurfaceDiagram` (the dental module's tooth chart).
**`Button`'s primary variant is currently the wrong red** — `#F83E5A` instead of the brand
`#E80819`. The redesign fixes it.

---

## 9. Findings — what the redesign should resolve

Found while writing this document. Each was verified in the code.

| ID | Finding | Why it matters to design |
|---|---|---|
| **F-1** | **The client sidebar is not role-aware.** `clientManager` sees Billing and the whole Configuration group, which the API will not let them change. | Decide: hide, or show read-only with an explanation. |
| **F-2** | **"Login as" is offered to `internalManager`**, who may not impersonate. | The same decision, on the most sensitive action in the product. |
| **F-3** | **Two generations of the appointments list are both live** — CL-03 (in the nav) and CL-04 (linked from the dashboard and onboarding). | One screen must win. |
| **F-4** | **Three shipped capabilities have no reachable UI.** Per-staff schedule overrides, business-hours **breaks**, and the business-level deposit configuration exist only on `/client/staff/[id]` and `/client/settings` — pages **nothing links to**, written in English only, from an earlier generation of the portal. | Real features users cannot reach. They need homes: overrides → CL-05, breaks → CL-07, deposit config → CL-07 or CL-08. |
| **F-5** | **Three live nav items are "Coming soon" placeholders** (CL-11/12/13). | Design the destinations, or the placeholder treatment. |
| **F-6** | **Settings screens disagree about saving** — auto-save on IN-03, IN-09, CL-06, CL-07, CL-10; an explicit **Save changes** on IN-11. | Pick one rule and apply it everywhere. |
| **F-7** | **Two card systems and two table systems** across the portals, plus a card-and-table duplication inside IN-08. | One card, one table, one empty state, one toast. |
| **F-8** | **No error states.** Nearly every page swallows a failed fetch and renders zeros or an empty list. | An error state is a deliverable, not an edge case — the production database was unreachable for two weeks and the UI showed zeros. |
| **F-9** | **The activity-log drawer is a dialog to assistive tech even when closed.** | Fix in the rebuild. |
| **F-10** | **`Button` primary is the wrong red.** | Trivial, but it lives in the shared package, so it is everywhere. |
| **F-11** | **The earlier handoff spec is gone.** FEAT-25 cites `README.md §6` and `calendra-admin-copy.js` from a design zip that is no longer in the repo or on the machine. | **This document replaces it.** |

---

## 10. What we want back

In priority order.

1. **One design system for both portals** — colour (light **and** dark), type, spacing, radii,
   elevation, iconography. It should extend the Night Shift tokens in §4, not replace them,
   because the public site and the portal chrome already ship on them.
2. **The chrome**: sidebar (expanded / rail / drawer), header, breadcrumb, notification dropdown,
   command palette, language switcher — at **900px, 1100px and phone** widths.
3. **A component library**: button (every variant and state), input, select, date picker, switch,
   checkbox, radio, table (sortable, resizable, with a row menu), card, a pill for every status
   vocabulary named in §6–§7, tabs, pagination, modal, drawer, toast, tooltip, **empty state,
   loading state and error state**, progress bar, avatar.
4. **The 11 internal and 13 client screens**, desktop and phone. The day-job screens first:
   **IN-02 Businesses**, **IN-03 Business detail**, **CL-02 Schedule**, **CL-03/04 Appointments**,
   **CL-01 Dashboard**.
5. **The overlays** — the modals and 6 shared overlays in §6–§8, as patterns rather than 20
   bespoke designs.
6. **The modular future** (§5.4) — a nav that scales to verticals, the not-entitled/locked state,
   and a module catalogue on CL-09.
7. **Recommendations on F-1 → F-8.** These are product decisions we would rather make with you
   than hand you pre-decided.

### Please design with

- **Macedonian copy**, not English. Ask us for the real strings — there are 933 keys per language
  and we can export any of them.
- **Real-looking data**: Macedonian names, `+389 7X XXX XXX` phones, MKD prices (a haircut is
  300–600 ден.), `DD.MM.YYYY` dates, 24-hour times, Skopje / Bitola / Ohrid as cities.
- **The dense case**, not the pretty one: 40 appointments in a day, a business with no logo, a
  nine-word Macedonian service name, a plan with eleven features.

### Deliverable format

Figma, with a token/variable set that maps onto §4.1, components carrying variants for every state
named in each screen block, and both light and dark. We implement in Tailwind against CSS
variables, so **named tokens matter more than hex values**.

---

## Gaps

- The internal portal's **pages**, and the client portal **entirely**, are still pre-redesign. This
  document is the inventory, not the design. → [[Backlog]] FEAT-25, FEAT-28, FEAT-29
- SMS templates (eight, three locales) have no editing UI anywhere. Out of scope above, but it is a
  missing admin surface.
- `/user/bookings` — the customer's own booking history — is a one-line placeholder and is not
  covered here; it is a customer surface, not an admin one.
