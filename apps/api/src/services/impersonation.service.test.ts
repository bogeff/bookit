import { describe, it, expect, vi, beforeEach } from "vitest";

const mockPrisma = vi.hoisted(() => {
  const self: Record<string, any> = {};
  self.user = { findUnique: vi.fn() };
  self.business = { findFirst: vi.fn() };
  self.staffMember = { findFirst: vi.fn() };
  return self;
});

vi.mock("../lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("@bookit/db", () => ({ Prisma: {} }));
vi.mock("../lib/jwt", () => ({
  signAccessToken: vi.fn((payload: unknown) => `token-for-${JSON.stringify(payload)}`),
}));

const mockLogAudit = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
vi.mock("./audit.service", () => ({ logAudit: mockLogAudit }));

import { impersonateUser } from "./impersonation.service";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("impersonateUser", () => {
  it("returns not_found when the target user does not exist", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);
    const r = await impersonateUser("admin-1", "missing");
    expect(r.kind).toBe("not_found");
  });

  // Critical security boundary: admin must NOT be able to impersonate
  // another admin (would let them inherit admin permissions silently).
  it("returns not_found when the target is internalAdmin", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "u1", role: "internalAdmin", firstName: "A", lastName: "B", email: "x@y",
    });
    const r = await impersonateUser("admin-1", "u1");
    expect(r.kind).toBe("not_found");
  });

  it("returns not_found when the target is internalManager", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "u1", role: "internalManager", firstName: "A", lastName: "B", email: "x@y",
    });
    const r = await impersonateUser("admin-1", "u1");
    expect(r.kind).toBe("not_found");
  });

  it("returns not_found when the target is a customer (role=user)", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "u1", role: "user", firstName: "A", lastName: "B", email: "x@y",
    });
    const r = await impersonateUser("admin-1", "u1");
    expect(r.kind).toBe("not_found");
  });

  it("returns no_business_scope when clientAdmin has no business at all", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "u1", role: "clientAdmin", firstName: "A", lastName: "B", email: "x@y",
    });
    mockPrisma.business.findFirst.mockResolvedValue(null);
    const r = await impersonateUser("admin-1", "u1");
    expect(r.kind).toBe("no_business_scope");
  });

  // Important: admin must be able to impersonate even pending/suspended
  // businesses to debug them. The resolver does NOT filter by status.
  it("impersonates a clientAdmin of a pending business", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "u1", role: "clientAdmin", firstName: "A", lastName: "B", email: "x@y",
    });
    mockPrisma.business.findFirst.mockResolvedValue({ id: "biz-pending", name: "P" });

    const r = await impersonateUser("admin-1", "u1");
    expect(r.kind).toBe("ok");
    // The findFirst call must not filter by status — otherwise impersonating
    // pending/suspended businesses for debugging breaks.
    const call = mockPrisma.business.findFirst.mock.calls[0][0];
    expect(call.where).toEqual({ ownerId: "u1" });
  });

  it("impersonates a clientManager by looking up their active staff row", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "u2", role: "clientManager", firstName: "M", lastName: "G", email: "m@y",
    });
    mockPrisma.staffMember.findFirst.mockResolvedValue({
      businessId: "biz-2",
      business: { name: "Shop" },
    });

    const r = await impersonateUser("admin-1", "u2");
    expect(r.kind).toBe("ok");
    if (r.kind === "ok") {
      expect(r.user.id).toBe("u2");
    }
  });

  it("returns no_business_scope when clientManager has no active staff row", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "u2", role: "clientManager", firstName: "M", lastName: "G", email: "m@y",
    });
    mockPrisma.staffMember.findFirst.mockResolvedValue(null);

    const r = await impersonateUser("admin-1", "u2");
    expect(r.kind).toBe("no_business_scope");
  });

  it("only looks at active staff rows for clientManager", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "u2", role: "clientManager", firstName: "M", lastName: "G", email: "m@y",
    });
    mockPrisma.staffMember.findFirst.mockResolvedValue({
      businessId: "biz-2",
      business: { name: "Shop" },
    });
    await impersonateUser("admin-1", "u2");

    const call = mockPrisma.staffMember.findFirst.mock.calls[0][0];
    expect(call.where.isActive).toBe(true);
  });

  it("signs a JWT carrying impersonating:true and originalAdminId", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "u1", role: "clientAdmin", firstName: "A", lastName: "B", email: "x@y",
    });
    mockPrisma.business.findFirst.mockResolvedValue({ id: "biz-1", name: "Biz" });

    const r = await impersonateUser("admin-42", "u1");
    expect(r.kind).toBe("ok");
    if (r.kind === "ok") {
      expect(r.token).toContain('"impersonating":true');
      expect(r.token).toContain('"originalAdminId":"admin-42"');
      expect(r.token).toContain('"businessId":"biz-1"');
      expect(r.token).toContain('"role":"clientAdmin"');
    }
  });

  // Hard invariant: an impersonation must NEVER return a token without an
  // audit log entry. If the audit write fails, the impersonation fails too.
  it("writes an audit log row before returning the token", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "u1", role: "clientAdmin", firstName: "Ali", lastName: "Bob", email: "x@y",
    });
    mockPrisma.business.findFirst.mockResolvedValue({ id: "biz-1", name: "Biz" });

    await impersonateUser("admin-42", "u1");

    expect(mockLogAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: "admin-42",
        action: "IMPERSONATION_STARTED",
        targetId: "u1",
        metadata: expect.objectContaining({
          targetEmail: "x@y",
          targetName: "Ali Bob",
          businessId: "biz-1",
          bizName: "Biz",
        }),
      }),
    );
  });

  it("propagates the error and does NOT return a token when audit fails", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "u1", role: "clientAdmin", firstName: "A", lastName: "B", email: "x@y",
    });
    mockPrisma.business.findFirst.mockResolvedValue({ id: "biz-1", name: "Biz" });
    mockLogAudit.mockRejectedValueOnce(new Error("audit-db-down"));

    await expect(impersonateUser("admin-42", "u1")).rejects.toThrow("audit-db-down");
  });

  // Defense-in-depth: the route restricts this to internalAdmin, but the
  // service must also refuse a non-admin actorRole so the rule survives a
  // future caller that forgets the route guard.
  it("returns forbidden_actor when actorRole is internalManager", async () => {
    const r = await impersonateUser("mgr-1", "u1", "internalManager");
    expect(r.kind).toBe("forbidden_actor");
    // Must bail before touching the DB.
    expect(mockPrisma.user.findUnique).not.toHaveBeenCalled();
  });

  it.each(["clientAdmin", "clientManager", "user"] as const)(
    "returns forbidden_actor when actorRole is %s",
    async (role) => {
      const r = await impersonateUser("x", "u1", role);
      expect(r.kind).toBe("forbidden_actor");
    },
  );

  it("proceeds when actorRole is internalAdmin", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "u1", role: "clientAdmin", firstName: "A", lastName: "B", email: "x@y",
    });
    mockPrisma.business.findFirst.mockResolvedValue({ id: "biz-1", name: "Biz" });
    const r = await impersonateUser("admin-1", "u1", "internalAdmin");
    expect(r.kind).toBe("ok");
  });

  it("proceeds when actorRole is omitted (legacy callers rely on route guard)", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "u1", role: "clientAdmin", firstName: "A", lastName: "B", email: "x@y",
    });
    mockPrisma.business.findFirst.mockResolvedValue({ id: "biz-1", name: "Biz" });
    const r = await impersonateUser("admin-1", "u1");
    expect(r.kind).toBe("ok");
  });

  it("returns the target user's display fields", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "u1",
      role: "clientAdmin",
      firstName: "Ali",
      lastName: "Bob",
      email: "ali@bob.com",
    });
    mockPrisma.business.findFirst.mockResolvedValue({ id: "biz-1", name: "Biz" });

    const r = await impersonateUser("admin-1", "u1");
    expect(r.kind).toBe("ok");
    if (r.kind === "ok") {
      expect(r.user).toEqual({
        id: "u1",
        firstName: "Ali",
        lastName: "Bob",
        email: "ali@bob.com",
      });
    }
  });
});
