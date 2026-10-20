import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  test: {
    globals: false,
    environment: "jsdom",
    // IMP-27: same load-flake guard as apps/web/vitest.config.ts — threads
    // instead of forks, at most 2 workers, generous per-test timeout.
    pool: "threads",
    maxWorkers: 2,
    testTimeout: 20000,

    setupFiles: ["./src/test-setup.ts"],
    coverage: {
      provider: "v8",
      include: ["src/**/*.tsx", "src/**/*.ts"],
      exclude: [
        "src/**/*.test.tsx",
        "src/**/*.test.ts",
        "src/index.ts",
        "src/test-setup.ts",
      ],
      thresholds: { lines: 80, branches: 80 },
      reporter: ["text", "json", "html"],
    },
  },
});
