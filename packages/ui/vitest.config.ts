import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  test: {
    globals: false,
    environment: "jsdom",
    pool: "forks",
    singleFork: true,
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
