import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  test: {
    globals: false,
    environment: "jsdom",

    setupFiles: ["./src/test-setup.ts"],
    coverage: {
      provider: "v8",
      // Scope coverage to components that have tests. Expand as more
      // components get unit tests so the 80% threshold stays meaningful.
      include: [
        "src/components/OnboardingDrawer.tsx",
        "src/components/HoverTooltip.tsx",
        "src/components/LoginModal.tsx",
        "src/app/profile/page.tsx",
      ],
      exclude: [
        "src/**/*.test.tsx",
        "src/**/*.test.ts",
        "src/test-setup.ts",
      ],
      thresholds: { lines: 80, branches: 80 },
      reporter: ["text", "json", "html"],
    },
  },
});
