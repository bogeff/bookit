import "dotenv/config";
import { createApp } from "./app";
import { prisma } from "./lib/prisma";

process.on("unhandledRejection", (reason) => {
  console.error("[fatal] Unhandled rejection:", reason);
});

process.on("uncaughtException", (err) => {
  console.error("[fatal] Uncaught exception:", err);
  process.exit(1);
});

const PORT = parseInt(process.env.PORT ?? process.env.API_PORT ?? "4000", 10);

const app = createApp();

app.listen(PORT, "0.0.0.0", async () => {
  console.log(`Calendra API running on 0.0.0.0:${PORT}`);
  try {
    await prisma.$connect();
    console.log("Database connected successfully");
  } catch (err) {
    console.error("Database connection failed:", err);
  }
});
