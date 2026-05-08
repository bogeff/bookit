import express, { type Express } from "express";
import cors from "cors";
import path from "path";
import { authRouter } from "./routes/auth.routes";
import { registrationRouter } from "./routes/registration.routes";
import { internalRouter } from "./routes/internal.routes";
import { clientRouter } from "./routes/client.routes";
import { publicRouter } from "./routes/public.routes";
import { uploadRouter } from "./routes/upload.routes";

export function createApp(): Express {
  const app = express();

  // ── Core middleware ────────────────────────────────────────────────────────
  app.use(express.json());
  app.use(
    cors({
      origin: process.env.CORS_ORIGIN ?? "http://localhost:3000",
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

  return app;
}
