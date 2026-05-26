import { prisma } from "../lib/prisma";

// ─────────────────────────────────────────────────────────────────────────────
// Payouts — internal admin records when money has been wired to a business.
// The shape returned by these helpers is what the internal portal renders,
// so the Number(...) casts on Decimal columns happen here once, not in the
// route handler.
// ─────────────────────────────────────────────────────────────────────────────

export interface PayoutDTO {
  id: string;
  businessName: string;
  periodFrom: string; // ISO
  periodTo: string;   // ISO
  depositsCollected: number;
  subscriptionFee: number;
  amountSent: number;
  status: string;
  notes: string | null;
  createdAt: string;  // ISO
}

export async function listPayouts(): Promise<PayoutDTO[]> {
  const payouts = await prisma.payout.findMany({
    include: { business: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
  });

  return payouts.map((p) => ({
    id: p.id,
    businessName: p.business.name,
    periodFrom: p.periodFrom.toISOString(),
    periodTo: p.periodTo.toISOString(),
    depositsCollected: Number(p.depositsCollected),
    subscriptionFee: Number(p.subscriptionFee),
    amountSent: Number(p.amountSent),
    status: p.status,
    notes: p.notes,
    createdAt: p.createdAt.toISOString(),
  }));
}

export interface CreatePayoutInput {
  businessId: string;
  periodFrom: string;
  periodTo: string;
  depositsCollected: number;
  subscriptionFee: number;
  amountSent: number;
  notes?: string | null;
}

export type CreatePayoutResult =
  | { kind: "business_not_found" }
  | { kind: "ok"; payout: PayoutDTO };

export async function createPayout(input: CreatePayoutInput): Promise<CreatePayoutResult> {
  const business = await prisma.business.findUnique({
    where: { id: input.businessId },
    select: { id: true, name: true },
  });
  if (!business) return { kind: "business_not_found" };

  const payout = await prisma.payout.create({
    data: {
      businessId: input.businessId,
      periodFrom: new Date(input.periodFrom),
      periodTo: new Date(input.periodTo),
      depositsCollected: input.depositsCollected,
      subscriptionFee: input.subscriptionFee,
      amountSent: input.amountSent,
      status: "pending",
      notes: input.notes ?? null,
    },
  });

  return {
    kind: "ok",
    payout: {
      id: payout.id,
      businessName: business.name,
      periodFrom: payout.periodFrom.toISOString(),
      periodTo: payout.periodTo.toISOString(),
      depositsCollected: Number(payout.depositsCollected),
      subscriptionFee: Number(payout.subscriptionFee),
      amountSent: Number(payout.amountSent),
      status: payout.status,
      notes: payout.notes,
      createdAt: payout.createdAt.toISOString(),
    },
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Deposit summary — used for the manual "what do we owe this business" view.
// ─────────────────────────────────────────────────────────────────────────────

export interface DepositSummary {
  depositsCollected: number;
  subscriptionMonthlyFee: number | null;
  subscriptionPlan: string | null;
  subscriptionStatus: string | null;
}

export async function getDepositSummary(
  businessId: string,
  from: Date,
  to: Date,
): Promise<DepositSummary> {
  // Set toDate to end of day so the same calendar date is inclusive.
  const toEod = new Date(to);
  toEod.setHours(23, 59, 59, 999);

  const [result, subscription] = await Promise.all([
    prisma.payment.aggregate({
      where: {
        type: "deposit",
        status: "completed",
        createdAt: { gte: from, lte: toEod },
        booking: { businessId },
      },
      _sum: { amount: true },
    }),
    prisma.subscription.findUnique({
      where: { businessId },
      select: { monthlyFee: true, plan: true, status: true },
    }),
  ]);

  return {
    depositsCollected: Number(result._sum.amount ?? 0),
    subscriptionMonthlyFee: subscription ? Number(subscription.monthlyFee) : null,
    subscriptionPlan: subscription?.plan ?? null,
    subscriptionStatus: subscription?.status ?? null,
  };
}
