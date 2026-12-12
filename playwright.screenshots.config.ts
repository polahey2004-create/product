import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/screenshots",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: "list",
  timeout: 90_000,
  use: {
    baseURL: "http://127.0.0.1:3102",
    trace: "off",
    ...devices["Desktop Chrome"],
    ...(process.env.RADAR_CHROMIUM_EXECUTABLE_PATH ? { launchOptions: { executablePath: process.env.RADAR_CHROMIUM_EXECUTABLE_PATH } } : {}),
  },
  webServer: {
    command: "npm run dev -- --hostname 127.0.0.1 --port 3102",
    cwd: process.env.RADAR_TEST_APP_DIR,
    url: "http://127.0.0.1:3102",
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
      COURSE_DEMO: "true",
      LLM_MODE: "fixture",
    },
  },
});
