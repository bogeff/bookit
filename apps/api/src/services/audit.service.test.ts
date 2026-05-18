import { describe, it, expect, vi, beforeEach } from "vitest";

const mockPrisma = vi.hoisted(() => ({
  auditLog: { create: vi.fn() },
}));

vi.mock("../lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("@bookit/db", () => ({ Prisma: {} }));

import { logAudit } from "./audit.service";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("logAudit", () => {
  it("creates an audit log entry with all fields", async () => {
    mockPrisma.auditLog.create.mockResolvedValue({});

    await logAudit({
      actorId: "actor-uuid",
      action: "SERVICE_CREATED",
      entityType: "service",
      businessId: "biz-uuid",
      metadata: { serviceName: "Haircut" },
    });

    expect(mockPrisma.auditLog.create).toHaveBeenCalledOnce();
    expect(mockPrisma.auditLog.create).toHaveBeenCalledWith({
      data: {
        actorId: "actor-uuid",
        action: "SERVICE_CREATED",
        targetId: null,
        entityType: "service",
        businessId: "biz-uuid",
        metadata: { serviceName: "Haircut" },
      },
    });
  });

  it("defaults entityType and businessId to null when omitted", async () => {
    mockPrisma.auditLog.create.mockResolvedValue({});

    await logAudit({ actorId: "actor-uuid", action: "SOME_ACTION" });

    const call = mockPrisma.auditLog.create.mock.calls[0][0];
    expect(call.data.entityType).toBeNull();
    expect(call.data.businessId).toBeNull();
  });

  it("uses empty object for metadata when omitted", async () => {
    mockPrisma.auditLog.create.mockResolvedValue({});

    await logAudit({ actorId: "actor-uuid", action: "SOME_ACTION" });

    const call = mockPrisma.auditLog.create.mock.calls[0][0];
    expect(call.data.metadata).toEqual({});
  });

  it("does not throw when prisma.auditLog.create rejects", async () => {
    mockPrisma.auditLog.create.mockRejectedValue(new Error("FK constraint"));
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(
      logAudit({ actorId: "actor-uuid", action: "SERVICE_CREATED" })
    ).resolves.toBeUndefined();

    consoleSpy.mockRestore();
  });

  it("logs the error message to console.error on failure", async () => {
    mockPrisma.auditLog.create.mockRejectedValue(new Error("DB down"));
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    await logAudit({ actorId: "actor-uuid", action: "SERVICE_CREATED" });

    expect(consoleSpy).toHaveBeenCalledWith(
      "[audit] failed to log:",
      "SERVICE_CREATED",
      "DB down"
    );

    consoleSpy.mockRestore();
  });
});
