import { PrismaClient } from "@prisma/client";

// Re-export all Prisma types so consumers don't import @prisma/client directly
export * from "@prisma/client";

// Singleton — safe for Node.js long-running processes
const globalForPrisma = globalThis as unknown as { prisma: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["query", "error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
