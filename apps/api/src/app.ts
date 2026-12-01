import express, { type Express, type Request, type Response, type NextFunction } from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import path from "path";
import { authRouter } from "./routes/auth.routes";
import { registrationRouter } from "./routes/registration.routes";
import { internalRouter } from "./routes/internal.routes";
import { clientRouter } from "./routes/client.routes";
import { dentalRouter } from "./routes/dental.routes";
import { publicRouter } from "./routes/public.routes";
import { uploadRouter } from "./routes/upload.routes";
import { parseCorsOrigins } from "./lib/cors";
import { asyncHandler } from "./lib/async-handler";
import { databaseHealth, isDatabaseError, recordDatabaseFailure } from "./lib/db-health";
import { probeDatabase } from "./lib/db-probe";

export function createApp(): Express {
  const app = express();

  // Behind Railway/Render/Vercel the real client IP is in X-Forwarded-For.
  // express-rate-limit needs this to key by real IP rather than the proxy's.
  // Limited to 1 hop — only the immediate proxy is trusted, preventing
  // spoofed XFF chains from an attacker.
  app.set("trust proxy", 1);

  // ── Security headers ───────────────────────────────────────────────────────
  // Defaults are fine for a JSON API — set X-Content-Type-Options, X-DNS-Prefetch-Control,
  // X-Download-Options, X-Frame-Options=DENY, Strict-Transport-Security (HTTPS only),
  // Referrer-Policy=no-referrer, Cross-Origin-Resource-Policy=same-origin, etc.
  // CSP is left to the web app — this API only serves JSON + uploaded static files.
  app.use(
    helmet({
      // Allow uploaded files to be requested from the web origin in dev/prod.
      crossOriginResourcePolicy: { policy: "cross-origin" },
    }),
  );

  // ── Core middleware ────────────────────────────────────────────────────────
  app.use(express.json({ limit: "1mb" }));
  app.use(cookieParser());
  app.use(
    cors({
      origin: parseCorsOrigins(process.env.CORS_ORIGIN),
      credentials: true,
    })
  );

  // ── Static file serving (uploaded logos etc.) ──────────────────────────────
  app.use("/uploads", express.static(path.join(process.cwd(), "uploads")));

  // ── Health checks ──────────────────────────────────────────────────────────
  // Two endpoints, because liveness and readiness are different questions and
  // conflating them hid a ten-day outage: the database was unreachable from
  // 2026-11-17 while this path answered 200 the whole time.
  // → 2026-11-27-single-production-environment

  // Liveness. **Never queries the database** — Railway's healthcheck hits this
  // every few seconds, and a query here would hold a scale-to-zero compute
  // awake, which is the failure being reported. Always 200 while the process is
  // up, so Railway's deploy semantics are unchanged; the `database` block is
  // what a monitor should read, and it is built from observations the process
  // already made.
  app.get("/health", (_req, res) => {
    res.json({
      status: "ok",
      ts: new Date().toISOString(),
      database: databaseHealth(),
    });
  });

  // Readiness. Runs one `SELECT 1` (cached for a minute) and answers **503**
  // when the database cannot be reached, so an uptime check pointed here fails
  // when the API is unable to serve real traffic. Do not point Railway's
  // healthcheck at it, and on the Neon free plan do not poll it faster than
  // hourly — every probe is a wake-up.
  app.get(
    "/health/ready",
    asyncHandler(async (_req: Request, res: Response) => {
      const probe = await probeDatabase();
      res.status(probe.ok ? 200 : 503).json({
        status: probe.ok ? "ready" : "degraded",
        ts: new Date().toISOString(),
        database: { ...databaseHealth(), probe },
      });
    })
  );

  // ── Routes ─────────────────────────────────────────────────────────────────
  app.use("/api/v1/auth", authRouter);
  app.use("/api/v1/registrations", registrationRouter);
  app.use("/api/v1/internal", internalRouter);
  // Mounted before the client router: Express matches prefixes in order, so
  // /api/v1/client would swallow these paths and 404 them.
  app.use("/api/v1/client/dental", dentalRouter);
  app.use("/api/v1/client", clientRouter);
  app.use("/api/v1/public", publicRouter);
  app.use("/api/v1/public/upload", uploadRouter);

  // ── 404 fallback ───────────────────────────────────────────────────────────
  app.use((_req, res) => {
    res.status(404).json({
      success: false,
      error: { code: "NOT_FOUND", message: "Route not found" },
    });
  });

  // ── Global error handler ──────────────────────────────────────────────────
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    // Every request that fails because the database is unreachable passes
    // through here, which makes this the one place that learns about an outage
    // without spending a query of its own. `/health` reports what it records.
    if (isDatabaseError(err)) recordDatabaseFailure(err);
    console.error("[error]", err);
    if (!res.headersSent) {
      res.status(500).json({
        success: false,
        error: { code: "INTERNAL_ERROR", message: "Internal server error" },
      });
    }
  });

  return app;
}
