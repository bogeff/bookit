import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: false,
    environment: "node",

    testTimeout: 30000,
    env: {
      DATABASE_URL: "postgresql://test:test@localhost:5432/test",
      JWT_SECRET: "test-jwt-secret",
      JWT_REFRESH_SECRET: "test-refresh-secret",
      JWT_EXPIRES_IN: "15m",
      JWT_REFRESH_EXPIRES_IN: "7d",
      NODE_ENV: "test",
    },
    coverage: {
      provider: "v8",
      // Cover the whole source tree, not a hand-picked allowlist. Routes are
      // tracked but excluded from the threshold gate while their business
      // logic is being extracted into services file-by-file. After a route
      // is extracted (e.g. auth.routes.ts → auth.service.ts), the remaining
      // route file is HTTP plumbing — covering it requires integration
      // tests, which we'll add as a follow-up.
      include: ["src/**/*.ts"],
      exclude: [
        "src/**/*.test.ts",
        "src/index.ts",         // process boot, signal handlers
        "src/app.ts",           // Express wire-up
        "src/routes/**",        // pending route → service extraction
        "src/lib/prisma.ts",    // 1-line re-export (test-mocking seam)
      ],
      thresholds: {
        lines: 80,
        branches: 80,
        functions: 80,
        statements: 80,
      },
      reporter: ["text", "json", "html"],
    },
  },
});
