import { prisma } from "../lib/prisma";
import { Prisma } from "@bookit/db";

export interface AuditEntry {
  actorId: string;
  action: string;
  targetId?: string | null;
  entityType?: string | null;
  businessId?: string | null;
  metadata?: Record<string, unknown>;
}

export async function logAudit(entry: AuditEntry): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        actorId: entry.actorId,
        action: entry.action,
        targetId: entry.targetId ?? null,
        entityType: entry.entityType ?? null,
        businessId: entry.businessId ?? null,
        metadata: (entry.metadata ?? {}) as Prisma.InputJsonValue,
      },
    });
  } catch (err) {
    // target FK currently only points to users; skip for non-user targets
    console.error("[audit] failed to log:", entry.action, err instanceof Error ? err.message : err);
  }
}
