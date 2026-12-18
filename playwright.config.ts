import { defineConfig, devices } from "@playwright/test";
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: "list",
  use: { baseURL: "http://127.0.0.1:3100", trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "npm run dev -- --hostname 127.0.0.1 --port 3100",
    url: "http://127.0.0.1:3100",
    // Keep browser tests isolated from unrelated dev servers on the machine.
    reuseExistingServer: false,
    timeout: 120000,
    env: {
      COURSE_DEMO: "true",
      LLM_MODE: "fixture",
      // Browser E2E tests stub all Supabase requests. These local-only values
      // let the client initialize and produce the `sb-127-auth-token` storage key.
      NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:55321",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "e2e-publishable-key",
    },
  },
});
