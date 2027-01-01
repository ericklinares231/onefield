// Browser tests (Playwright): the dry run's whole day, phone and office, plus the
// tricky cases (double taps, two tabs, used sign-in links, losing signal).
// They run against a local build (npm run build, npx next start) on the live
// database, as made-up test people in the Test firm only (@example.test).
//   npm run e2e            (E2E_BASE=http://localhost:3000 by default)
import { defineConfig, devices } from "@playwright/test";

// The secret key is read here on this Mac only, from the git-ignored .env.local.
try {
  process.loadEnvFile(".env.local");
} catch (e) {
  if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
}
// The service worker's own requests (offline step B) go through the tests' network
// switches too, so "no signal" cuts them off as it would on a phone.
process.env.PW_EXPERIMENTAL_SERVICE_WORKER_NETWORK_EVENTS = "1";
for (const key of ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SECRET_KEY"]) {
  if (!process.env[key]) throw new Error(`Browser tests need ${key} (in .env.local on this Mac)`);
}

export default defineConfig({
  testDir: "tests/e2e",
  testMatch: /.*\.spec\.mjs$/,
  // One at a time: the steps share test people, and a tech has one open visit at a time.
  workers: 1,
  fullyParallel: false,
  timeout: 240_000,
  expect: { timeout: 15_000 },
  reporter: [["list"]],
  outputDir: "test-results",
  use: {
    baseURL: process.env.E2E_BASE ?? "http://localhost:3000",
    // An iPhone-size screen in the Mac's own Google Chrome (no browser download).
    ...devices["iPhone 14"],
    browserName: "chromium",
    channel: "chrome",
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
});
