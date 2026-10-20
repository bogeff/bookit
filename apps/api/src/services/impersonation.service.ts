import { prisma } from "../lib/prisma";
import { signAccessToken } from "../lib/jwt";
import type { JwtPayload, Role } from "@bookit/types";
import { logAudit } from "./audit.service";

// ─────────────────────────────────────────────────────────────────────────────
// Impersonation — produce a scoped access token for an internal admin to act
// as a client user. The audit log entry is mandatory and inseparable from
// the token mint, so the call site can't accidentally skip it.
//
// Hard guarantees:
//   - Only client roles can be impersonated (admins can't impersonate other admins).
//   - Token carries `impersonating: true` + originalAdminId so the API can
//     refuse irreversible operations and the UI can render a banner.
//   - Every successful impersonation creates an audit row before the token
//     is returned. If the audit write fails, the token is NOT returned.
// ─────────────────────────────────────────────────────────────────────────────

export type ImpersonateResult =
  | { kind: "not_found" }
  | { kind: "no_business_scope" }
  | { kind: "forbidden_actor" }
  | {
      kind: "ok";
      token: string;
      user: { id: string; firstName: string; lastName: string; email: string };
    };

export async function impersonateUser(
  actorAdminId: string,
  targetUserId: string,
  actorRole?: Role,
): Promise<ImpersonateResult> {
  // Defense-in-depth: only internalAdmin may impersonate. The route already
  // gates this, but re-checking here keeps the invariant if a future caller
  // forgets the guard. When actorRole is omitted (legacy callers) we don't
  // block — the route guard remains the authority in that case.
  if (actorRole !== undefined && actorRole !== "internalAdmin") {
    return { kind: "forbidden_actor" };
  }

  const target = await prisma.user.findUnique({
    where: { id: targetUserId },
    select: { id: true, role: true, firstName: true, lastName: true, email: true },
  });

  // Internal-to-internal impersonation is disallowed — admins keep their own
  // identity. Customer impersonation is also not exposed via this endpoint.
  const role = target?.role as Role | undefined;
  if (!target || (role !== "clientAdmin" && role !== "clientManager")) {
    return { kind: "not_found" };
  }

  const scope = await resolveBusinessScope(target.id, role);
  if (!scope) return { kind: "no_business_scope" };

  const payload: JwtPayload = {
    sub: target.id,
    role,
    businessId: scope.businessId,
    impersonating: true,
    originalAdminId: actorAdminId,
  };

  const token = signAccessToken(payload);

  // Audit BEFORE returning the token — if the audit write fails, no token
  // leaves the function. This is what makes "every impersonation is logged"
  // a hard invariant instead of best-effort.
  await logAudit({
    actorId: actorAdminId,
    action: "IMPERSONATION_STARTED",
    targetId: target.id,
    entityType: "system",
    metadata: {
      targetEmail: target.email,
      targetName: `${target.firstName} ${target.lastName}`,
      businessId: scope.businessId,
      bizName: scope.businessName,
    },
  });

  return {
    kind: "ok",
    token,
    user: {
      id: target.id,
      firstName: target.firstName,
      lastName: target.lastName,
      email: target.email,
    },
  };
}

async function resolveBusinessScope(
  userId: string,
  role: Role,
): Promise<{ businessId: string; businessName: string } | null> {
  if (role === "clientAdmin") {
    // Don't filter by status — admins must be able to impersonate
    // pending/suspended businesses to debug them.
    const biz = await prisma.business.findFirst({
      where: { ownerId: userId },
      select: { id: true, name: true },
    });
    return biz ? { businessId: biz.id, businessName: biz.name } : null;
  }
  // clientManager: find the active staff row.
  const staff = await prisma.staffMember.findFirst({
    where: { userId, isActive: true },
    select: { businessId: true, business: { select: { name: true } } },
  });
  return staff
    ? { businessId: staff.businessId, businessName: staff.business.name }
    : null;
}
