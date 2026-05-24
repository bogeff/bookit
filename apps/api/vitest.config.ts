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
      include: [
        "src/lib/jwt.ts",
        "src/lib/compute-onboarding.ts",
        "src/middleware/auth.middleware.ts",
        "src/middleware/tenant.middleware.ts",
        "src/services/booking.service.ts",
        "src/services/otp.service.ts",
      ],
      thresholds: { lines: 80, branches: 80 },
      reporter: ["text", "json", "html"],
    },
  },
});
