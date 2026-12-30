import { defineConfig } from "@playwright/test";

// Runs against a production build talking to e2e/mock/supabase.mjs, so the
// signed-in flows (tipping above all) are covered without a real database.
// NEXT_PUBLIC_* is baked in at build time: `npm run e2e:build` builds with the
// right values, then `npm run e2e`.
const env = {
  NEXT_PUBLIC_SUPABASE_URL: "http://localhost:54399",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "placeholder-anon-key",
  SUPABASE_SERVICE_ROLE_KEY: "placeholder-service-key",
  REVALIDATE_SECRET: "test",
};

export default defineConfig({
  testDir: "./e2e",
  timeout: 30_000,
  // the mock holds one shared state
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: "http://localhost:3111",
    // Sandboxed dev environments ship a system chromium instead of
    // letting Playwright download its own matching build - point at it
    // via env var there; CI/local installs use the default resolution.
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
      : undefined,
  },
  webServer: [
    {
      command: "node e2e/mock/supabase.mjs",
      url: "http://localhost:54399/__session",
      reuseExistingServer: !process.env.CI,
      env,
    },
    {
      command: "npm run start -- -p 3111",
      url: "http://localhost:3111/login",
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      env,
    },
  ],
});
