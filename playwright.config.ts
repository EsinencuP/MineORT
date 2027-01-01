import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.E2E_PORT ?? 3200);
const baseURL = process.env.E2E_BASE_URL ?? `http://localhost:${port}`;

// Smoke runs against a production build with every wave flag OFF (P0 only),
// unless E2E_BASE_URL points at a deployed staging/preview.
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1, // staging specs share fixture users
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    // a missing button fails here, not at the end of the whole test
    actionTimeout: 15_000,
    baseURL,
    trace: "retain-on-failure",
    // Local escape hatch: reuse an already installed Chromium instead of downloading one.
    launchOptions: process.env.PW_CHROMIUM_PATH
      ? { executablePath: process.env.PW_CHROMIUM_PATH }
      : {},
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    {
      name: "mobile-320",
      use: { ...devices["Pixel 5"], viewport: { width: 320, height: 640 } },
    },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: `npm run build && npx next start -p ${port}`,
        url: baseURL,
        reuseExistingServer: false,
        env: {
          APP_URL: baseURL,
          APP_ENV: "local",
          TEST_LOGIN_ENABLED: process.env.TEST_LOGIN_ENABLED ?? "",
          TEST_LOGIN_SECRET: process.env.TEST_LOGIN_SECRET ?? "",
          FF_P1A: process.env.FF_P1A ?? "",
          FF_P1B: process.env.FF_P1B ?? "",
          FF_P1B_SOCIAL: process.env.FF_P1B_SOCIAL ?? "",
          FF_P1B_GUILDS: process.env.FF_P1B_GUILDS ?? "",
          FF_P1C: process.env.FF_P1C ?? "",
          FF_P1C_ATLAS: process.env.FF_P1C_ATLAS ?? "",
          FF_SOCIAL_COMMENTS: process.env.FF_SOCIAL_COMMENTS ?? "",
          FF_COMMUNITY_EVENTS: process.env.FF_COMMUNITY_EVENTS ?? "",
          FF_COMMUNITY_NOTIFICATIONS:
            process.env.FF_COMMUNITY_NOTIFICATIONS ?? "",
          FF_COMMUNITY_SMS: process.env.FF_COMMUNITY_SMS ?? "",
          FF_COMMUNITY_PROGRESS: process.env.FF_COMMUNITY_PROGRESS ?? "",
          FF_COMMUNITY_COLLECTIONS: process.env.FF_COMMUNITY_COLLECTIONS ?? "",
          FF_COMMUNITY_BUILDS: process.env.FF_COMMUNITY_BUILDS ?? "",
          FF_COMMUNITY_WIKI: process.env.FF_COMMUNITY_WIKI ?? "",
          // the staging specs walk through invitations and applications
          FF_INVITATIONS: process.env.FF_INVITATIONS ?? "true",
          FF_TELEGRAM_MINIAPP: process.env.FF_TELEGRAM_MINIAPP ?? "",
        },
        timeout: 180_000,
      },
});
