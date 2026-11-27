import "dotenv/config";
import type { Server } from "node:http";
import { createApp } from "./app";
import { prisma } from "./lib/prisma";
import { checkOnboardingSLA } from "./services/app-notifications.service";
import { startReminderWorker, stopReminderWorker } from "./services/reminder.service";
import { pollMinutes } from "./lib/poll-interval";
import { recordDatabaseFailure, recordDatabaseSuccess } from "./lib/db-health";
import { ONBOARDING_SLA_POLL_MINUTES, REMINDER_QUEUE_POLL_MINUTES } from "@bookit/config";

// Max time to wait for in-flight requests before forcing the process to exit.
// Railway's default SIGKILL grace period is 30s; we cap a bit earlier so the
// "force shutdown" log line actually makes it out before the kernel kills us.
const SHUTDOWN_GRACE_MS = 25_000;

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

let server: Server | null = null;
let shuttingDown = false;
let slaTimer: ReturnType<typeof setInterval> | null = null;

// Drain HTTP first, then disconnect Prisma. The order matters — closing
// Prisma while requests are still resolving causes obvious errors. A
// hard timeout ensures one hung request doesn't block the deploy.
async function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[shutdown] Received ${signal} — draining HTTP and disconnecting Prisma…`);

  if (slaTimer) clearInterval(slaTimer);
  stopReminderWorker();

  const force = setTimeout(() => {
    console.error("[shutdown] Grace period exceeded — forcing exit");
    process.exit(1);
  }, SHUTDOWN_GRACE_MS);
  force.unref();

  try {
    if (server) {
      await new Promise<void>((resolve, reject) => {
        server!.close((err) => (err ? reject(err) : resolve()));
      });
    }
    await prisma.$disconnect();
    clearTimeout(force);
    process.exit(0);
  } catch (err) {
    console.error("[shutdown] Error during shutdown:", err);
    clearTimeout(force);
    process.exit(1);
  }
}
process.once("SIGTERM", () => shutdown("SIGTERM"));
process.once("SIGINT",  () => shutdown("SIGINT"));

// ── Boot ──────────────────────────────────────────────────────────────────
const PORT = parseInt(process.env.PORT ?? process.env.API_PORT ?? "4000", 10);
const app  = createApp();

server = app.listen(PORT, "0.0.0.0", async () => {
  console.log(`Calendra API running on 0.0.0.0:${PORT}`);
  try {
    await prisma.$connect();
    console.log("Database connected successfully");
    recordDatabaseSuccess();
  } catch (err) {
    console.error("Database connection failed on startup:", err);
    // Record it so `/health` reports `database.state: "failing"` from boot,
    // without waiting for a request to fail first. An API that came up during
    // the November 2026 outage would have said so immediately.
    recordDatabaseFailure(err);
    // Don't exit — Prisma will reconnect lazily on the first query.
  }

  // Both workers below poll the database on a timer, which keeps a
  // scale-to-zero compute awake. Set either variable to 0 to switch that
  // worker off — required while the Neon project is on the free plan, whose
  // allowance a continuous poll exhausts. → 2026-11-27-single-production-environment
  const slaMinutes = pollMinutes(
    process.env.ONBOARDING_SLA_POLL_MINUTES,
    ONBOARDING_SLA_POLL_MINUTES
  );
  const reminderMinutes = pollMinutes(
    process.env.REMINDER_QUEUE_POLL_MINUTES,
    REMINDER_QUEUE_POLL_MINUTES
  );

  // Run the SLA check immediately on startup, then on its interval.
  if (slaMinutes > 0) {
    console.log(`[sla] Onboarding SLA check every ${slaMinutes} min`);
    checkOnboardingSLA().catch(console.error);
    slaTimer = setInterval(() => {
      checkOnboardingSLA().catch(console.error);
    }, slaMinutes * 60 * 1000);
  } else {
    console.log("[sla] Onboarding SLA check disabled (ONBOARDING_SLA_POLL_MINUTES=0)");
  }

  // Drain the reminder queue on its own in-process schedule. → FEAT-02
  if (reminderMinutes > 0) {
    startReminderWorker(reminderMinutes);
  } else {
    console.log("[reminders] Queue worker disabled (REMINDER_QUEUE_POLL_MINUTES=0)");
  }
});
