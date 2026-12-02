import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests for Red House (client SPA + PHP API on local XAMPP).
 *
 * Prerequisites: Apache + MySQL running in XAMPP (the API is served from
 * http://localhost/cholanproperties/server/public/api). The Vite dev server is
 * started automatically if it isn't already running.
 *
 * globalSetup creates/revives dedicated e2e accounts and switches the
 * WhatsApp gateway off for the run; globalTeardown restores it. See
 * e2e/support/db.php for the details and the safety checks.
 */
const BASE_URL = process.env.E2E_BASE_URL || "http://localhost:5173";
// One id per run, inherited by the worker processes, so listing titles are
// unique and specs never match leftovers from older runs.
process.env.E2E_RUN_ID ||= String(Date.now()).slice(-6);

export default defineConfig({
  testDir: "./e2e",
  outputDir: "./e2e/.results",
  globalSetup: "./e2e/global-setup.js",
  globalTeardown: "./e2e/global-teardown.js",
  // The specs share one database and some flows (unpublish → republish)
  // mutate listings other specs read, so run files one at a time.
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: [["list"], ["html", { outputFolder: "e2e/.report", open: "never" }]],
  use: {
    baseURL: BASE_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
    locale: "en-IN",
    timezoneId: "Asia/Kolkata",
  },
  projects: [
    { name: "desktop-chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1366, height: 900 } } },
    {
      name: "mobile-chromium",
      use: { ...devices["Pixel 7"] },
      // Layout smoke only — the data-flow specs run once, on desktop.
      testMatch: /smoke\.spec\.js/,
    },
  ],
  webServer: {
    command: "npx vite --port 5173 --strictPort",
    url: BASE_URL,
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
