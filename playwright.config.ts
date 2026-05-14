import { defineConfig } from "@playwright/test";

/**
 * Used by `npx playwright test` / codegen / trace defaults.
 * Main automation runs via `npm run add-goals` (tsx scripts).
 */
export default defineConfig({
  timeout: 120_000,
  expect: { timeout: 15_000 },
  use: {
    trace: "retain-on-failure",
    video: "retain-on-failure",
    screenshot: "only-on-failure",
    actionTimeout: 30_000,
    navigationTimeout: 60_000,
  },
  retries: 0,
});
