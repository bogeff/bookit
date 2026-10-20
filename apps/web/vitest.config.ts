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
    // IMP-27: the pre-push hook runs every package's tests *and* `next build`
    // at once. Vitest gives each worker a hard-coded 60 s to spawn and set up
    // jsdom, and with forks on a 4-core box that budget was blown ("Failed to
    // start forks worker"). Threads skip the per-file process spawn, and capping
    // workers keeps jsdom setups from starving each other. testTimeout covers
    // individual tests that run slow under the same load.
    pool: "threads",
    maxWorkers: 2,
    testTimeout: 20000,

    setupFiles: ["./src/test-setup.ts"],
    coverage: {
      provider: "v8",
      // Scope coverage to components that have tests. Expand as more
      // components get unit tests so the 80% threshold stays meaningful.
      // NOTE: src/app/profile/page.tsx is intentionally excluded — the profile
      // page is a large page (530 lines) whose 2FA card is well-tested but whose
      // form-editing, autosave, password-change, and avatar-upload sections are
      // not yet covered. Add it back once those flows have tests.
      include: [
        "src/components/CommandPalette.tsx",
        "src/components/Header.tsx",
        "src/components/OnboardingDrawer.tsx",
        "src/components/Sidebar.tsx",
        "src/components/HoverTooltip.tsx",
        "src/components/LoginModal.tsx",
        "src/components/ThemeToggle.tsx",
        "src/contexts/ThemeContext.tsx",
        "src/lib/notification-i18n.ts",
        "src/lib/portal-nav.ts",
        "src/lib/portal-sidebar.ts",
        "src/lib/theme.ts",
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
