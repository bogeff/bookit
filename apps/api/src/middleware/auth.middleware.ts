import { Request, Response, NextFunction } from "express";
import type { Role, JwtPayload } from "@bookit/types";
import { verifyAccessToken } from "../lib/jwt";

// Augment Express Request with our JWT payload
declare global {
  namespace Express {
    interface Request {
      user: JwtPayload;
    }
  }
}

// Extracts and verifies the Bearer token from the Authorization header.
// Attaches the decoded payload to req.user.
export function authenticate(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith("Bearer ")) {
    res.status(401).json({
      success: false,
      error: { code: "UNAUTHORIZED", message: "Missing or invalid Authorization header" },
    });
    return;
  }

  const token = authHeader.slice(7);
  try {
    req.user = verifyAccessToken(token);
    next();
  } catch {
    res.status(401).json({
      success: false,
      error: { code: "UNAUTHORIZED", message: "Invalid or expired token" },
    });
  }
}

// Requires that the authenticated user has one of the specified roles.
// Must be used after authenticate().
export function requireRole(...roles: Role[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        error: { code: "UNAUTHORIZED", message: "Not authenticated" },
      });
      return;
    }

    if (!roles.includes(req.user.role)) {
      res.status(403).json({
        success: false,
        error: { code: "FORBIDDEN", message: "Insufficient permissions" },
      });
      return;
    }

    next();
  };
}
