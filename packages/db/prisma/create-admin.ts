/**
 * Provision (or re-point) the platform internalAdmin on any environment.
 *
 * Unlike seed.ts this is safe to run against production: it touches exactly one
 * row, carries no credentials of its own, and refuses to do anything until the
 * target and the intent are both stated explicitly.
 *
 *   ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='...' CONFIRM=yes \
 *     pnpm --filter @bookit/db exec ts-node prisma/create-admin.ts
 *
 * Why it UPDATEs rather than deletes an existing admin: users are referenced by
 * audit_logs (actor and target), bookings and reviews. Deleting the row would
 * either fail on those constraints or orphan history that exists precisely so
 * admin actions stay attributable. Re-pointing the row retires the old
 * credential — which is the actual goal — and keeps the audit trail intact.
 */
import { PrismaClient, Role } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} must be set.`);
  return value;
}

async function main() {
  const email = required("ADMIN_EMAIL").trim().toLowerCase();
  const password = required("ADMIN_PASSWORD");
  const phone = process.env.ADMIN_PHONE?.trim();

  if (password.length < 12) {
    throw new Error("ADMIN_PASSWORD must be at least 12 characters.");
  }

  const target = (process.env.DATABASE_URL ?? "").replace(/\/\/[^@]*@/, "//***@");
  if (!target) throw new Error("DATABASE_URL must be set.");

  const existing = await prisma.user.findFirst({
    where: { role: Role.internalAdmin },
    orderBy: { createdAt: "asc" },
    select: { id: true, email: true, phone: true, createdAt: true },
  });

  console.log(`Target:   ${target}`);
  console.log(
    existing
      ? `Found:    internalAdmin ${existing.email} (created ${existing.createdAt.toISOString()})\n` +
          `Action:   re-point that row to ${email} and replace its password`
      : `Found:    no internalAdmin on this database\n` +
          `Action:   create ${email} as internalAdmin`,
  );

  if (process.env.CONFIRM !== "yes") {
    console.log("\nNothing written. Re-run with CONFIRM=yes to apply.");
    return;
  }

  const passwordHash = bcrypt.hashSync(password, 10);

  if (existing) {
    await prisma.user.update({
      where: { id: existing.id },
      data: { email, passwordHash, isVerified: true, ...(phone ? { phone } : {}) },
    });
    console.log(`\nDone — ${email} is now the internalAdmin (row ${existing.id} re-pointed).`);
  } else {
    if (!phone) {
      throw new Error("ADMIN_PHONE must be set when creating a new admin (users.phone is required and unique).");
    }
    const created = await prisma.user.create({
      data: {
        email,
        phone,
        passwordHash,
        role: Role.internalAdmin,
        firstName: process.env.ADMIN_FIRST_NAME ?? "Platform",
        lastName: process.env.ADMIN_LAST_NAME ?? "Admin",
        isVerified: true,
      },
    });
    console.log(`\nDone — created ${email} as internalAdmin (${created.id}).`);
  }

  console.log("Any existing sessions for the old credential remain valid until their refresh tokens expire.");
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
