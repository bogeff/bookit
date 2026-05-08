import { Request, Response, NextFunction } from "express";
import { prisma } from "../lib/prisma";

// Post-handler middleware that appends an audit log entry after a successful mutating request.
// Attach via: router.patch('/foo', authenticate, requireRole(...), handler, auditLog('ACTION'))
//
// For business-logic-level events use audit.service.ts directly instead.
export function auditLog(action: string) {
  return async (req: Request, res: Response, next: NextFunction) => {
    // Only log on successful mutation (2xx)
    res.on("finish", () => {
      if (res.statusCode >= 200 && res.statusCode < 300 && req.user) {
        prisma.auditLog
          .create({
            data: {
              actorId: req.user.sub,
              action,
              targetId: (req.params.id ?? req.params.businessId ?? req.params.userId) as string | undefined ?? null,
              metadata: {
                method: req.method,
                path: req.path,
                body: req.body,
              },
            },
          })
          .catch((err: unknown) => {
            console.error("[audit] Failed to write audit log:", err);
          });
      }
    });
    next();
  };
}
