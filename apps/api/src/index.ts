import "dotenv/config";
import { createApp } from "./app";
import { prisma } from "./lib/prisma";
import { checkOnboardingSLA } from "./services/app-notifications.service";

// ── Unhandled error safety net ─────────────────────────────────────────────
// Log but keep running for transient DB/network hiccups.
// Only exit on truly unexpected synchronous exceptions.
process.on("unhandledRejection", (reason) => {
  console.error("[warn] Unhandled promise rejection (non-fatal):", reason);
});

process.on("uncaughtException", (err) => {
  console.error("[fatal] Uncaught exception — shutting down:", err);
  prisma.$disconnect().finally(() => process.exit(1));
});

// ── Graceful shutdown (SIGTERM from tsx watch / Docker / Railway) ──────────
async function shutdown(signal: string) {
  console.log(`[shutdown] Received ${signal} — disconnecting Prisma…`);
  await prisma.$disconnect();
  process.exit(0);
}
process.once("SIGTERM", () => shutdown("SIGTERM"));
process.once("SIGINT",  () => shutdown("SIGINT"));

// ── Boot ──────────────────────────────────────────────────────────────────
const PORT = parseInt(process.env.PORT ?? process.env.API_PORT ?? "4000", 10);
const app  = createApp();

app.listen(PORT, "0.0.0.0", async () => {
  console.log(`Calendra API running on 0.0.0.0:${PORT}`);
  try {
    await prisma.$connect();
    console.log("Database connected successfully");
  } catch (err) {
    console.error("Database connection failed on startup:", err);
    // Don't exit — Prisma will reconnect lazily on the first query.
  }

  // Run SLA check immediately on startup, then every hour
  checkOnboardingSLA().catch(console.error);
  setInterval(() => {
    checkOnboardingSLA().catch(console.error);
  }, 60 * 60 * 1000);
});
