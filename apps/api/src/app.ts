import express, { type Express, type Request, type Response, type NextFunction } from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import path from "path";
import { authRouter } from "./routes/auth.routes";
import { registrationRouter } from "./routes/registration.routes";
import { internalRouter } from "./routes/internal.routes";
import { clientRouter } from "./routes/client.routes";
import { publicRouter } from "./routes/public.routes";
import { uploadRouter } from "./routes/upload.routes";
import { parseCorsOrigins } from "./lib/cors";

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

  // ── Health check ───────────────────────────────────────────────────────────
  app.get("/health", (_req, res) => {
    res.json({ status: "ok", ts: new Date().toISOString() });
  });

  // ── Routes ─────────────────────────────────────────────────────────────────
  app.use("/api/v1/auth", authRouter);
  app.use("/api/v1/registrations", registrationRouter);
  app.use("/api/v1/internal", internalRouter);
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
