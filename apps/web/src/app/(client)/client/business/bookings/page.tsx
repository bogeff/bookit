import { redirect } from 'next/navigation';

/**
 * The second generation of the appointments list, retired.
 *
 * `business/appointments` and `business/bookings` were the same screen twice —
 * identical types, constants and helpers, differing only in columns, one in the
 * sidebar and one linked from the dashboard and the onboarding tracker. A user
 * who reached both got two different answers to "my appointments".
 *
 * The redesign picks one, and it carries the columns of both: the diary columns
 * from `appointments` plus Price, Deposit and the full status vocabulary from
 * here. The only column not carried across is **For payment**, which the design
 * drops because it is price minus deposit and both are on the row.
 *
 * This stays as a redirect rather than a deletion because the dashboard, the
 * onboarding tracker and anyone's bookmarks still point here.
 *
 * → Backlog DISC-30, design handoff §9 F-3
 */
export default function BookingsPage() {
  redirect('/client/business/appointments');
}
