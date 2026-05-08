import { Request, Response, NextFunction } from "express";

// Verifies that the client-role user is operating within their own business scope.
// Must be used after authenticate() + requireRole('clientAdmin', 'clientManager').
//
// Usage: router.get('/services', authenticate, requireRole('clientAdmin','clientManager'), tenantGuard, handler)
//
// The handler can then safely use req.user.businessId to scope all DB queries.
export function tenantGuard(req: Request, res: Response, next: NextFunction): void {
  if (!req.user?.businessId) {
    res.status(403).json({
      success: false,
      error: {
        code: "FORBIDDEN",
        message: "No business scope in token",
      },
    });
    return;
  }
  next();
}

// Helper used inside route handlers to assert a resource belongs to the request's business.
// Throws a 403 response if the businessId does not match.
export function assertBusinessScope(
  res: Response,
  resourceBusinessId: string,
  tokenBusinessId: string
): boolean {
  if (resourceBusinessId !== tokenBusinessId) {
    res.status(403).json({
      success: false,
      error: {
        code: "FORBIDDEN",
        message: "Resource does not belong to your business",
      },
    });
    return false;
  }
  return true;
}
