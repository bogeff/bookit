import type { Role } from "@bookit/types";

// Ordered from most to least privileged — used by requireRole() middleware
export const ROLE_HIERARCHY: Role[] = [
  "internalAdmin",
  "internalManager",
  "clientAdmin",
  "clientManager",
  "user",
];

// Which roles belong to the internal (platform) group
export const INTERNAL_ROLES: Role[] = ["internalAdmin", "internalManager"];

// Which roles belong to the client (business) group
export const CLIENT_ROLES: Role[] = ["clientAdmin", "clientManager"];

// Roles that have full financial access within their scope
export const FINANCIAL_ROLES: Role[] = ["internalAdmin", "clientAdmin"];
