import "dotenv/config";
import { execSync } from "child_process";
import path from "path";
import { createApp } from "./app";

const PORT = parseInt(process.env.PORT ?? process.env.API_PORT ?? "4000", 10);

// Debug: confirm env vars are present
console.log("DATABASE_URL present:", !!process.env.DATABASE_URL);
console.log("PORT:", process.env.PORT);

// Run database migrations before starting the server
try {
  const dbPath = path.resolve(__dirname, "../../../packages/db");
  execSync("npx prisma migrate deploy", {
    cwd: dbPath,
    stdio: "inherit",
    env: { ...process.env },
    shell: true,
  });
  console.log("Migrations applied successfully");
} catch (err) {
  console.error("Migration failed — continuing anyway:", err);
}

const app = createApp();

app.listen(PORT, () => {
  console.log(`BookIt API running on http://localhost:${PORT}`);
});
