// Offline step B (owner, 2026-12-31) on a phone: today's visit, opened once with
// signal, opens again with no signal from the copy kept on the phone (with a banner),
// and so does its Start a sample screen; taps there wait and are sent when signal comes
// back; a screen never opened with signal shows the "No signal" page; only the open
// visit is kept, and the copy is deleted at check-out. Test people only.
import { mkdirSync } from "node:fs";
import path from "node:path";
import { devices, expect, test } from "@playwright/test";
import { admin, signedInPage, SHOTS } from "./helpers.mjs";
import { cancelTestJob, createTestJob, prepareRun, TEST_JOB_STREET } from "./test-jobs.mjs";

const ADMIN = "e2e.admin@example.test";
const TECH = "e2e.tech1@example.test";
const RUN = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "");
const OUT = path.join(SHOTS, "offline-b", RUN);
const COMPUTER = { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 900 } };
const NOTE = "Opened the visit with no signal (test).";

let jobUrl;
const shotOf = async (page, name) => {
  mkdirSync(OUT, { recursive: true });
  await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true });
};
/**
 * No signal for the page and for the service worker (the browser's offline switch
 * doesn't reach the worker, so its requests are cut here too; what it keeps still opens).
 */
const SERVER = /^https?:\/\/localhost:3000\//;
async function signal(p, on) {
  // Back on: the network first, then the phone says so (as on a real phone).
  if (on) await p.context().unroute(SERVER);
  else await p.context().route(SERVER, (r) => r.abort("internetdisconnected"));
  await p.context().setOffline(!on);
}
/** The paths of the pages kept on the phone. */
const kept = (p) => p.evaluate(async () => (await (await caches.open("onefield-visit")).keys()).map((r) => new URL(r.url).pathname));

test.describe.configure({ mode: "serial" });

test.beforeAll(async ({ browser }) => {
  const firmId = await prepareRun(browser, TECH);
  const p = await signedInPage(browser, ADMIN, COMPUTER);
  jobUrl = await createTestJob(p, firmId, `${RUN} ${TEST_JOB_STREET} (offline screens), Testville, MD 20000`);
});

test("phone: today's visit and Start a sample open with no signal; taps wait; the copy goes at check-out", async ({ browser }) => {
  const p = await signedInPage(browser, TECH);
  const visitPath = new URL(`${jobUrl}/visit`, "http://x").pathname;
  const jobPath = new URL(jobUrl, "http://x").pathname;

  // Before check-in nothing is kept (the page isn't an open visit).
  await p.goto(`${jobUrl}/visit`);
  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.getByRole("button", { name: "Check in", exact: true }).click();
  await expect(p.getByRole("heading", { name: /Air samples/ })).toBeVisible({ timeout: 30000 });
  // Checked in (no reload): the visit and its Start a sample screen are kept.
  await expect.poll(() => kept(p), { timeout: 30000 }).toEqual(expect.arrayContaining([visitPath, `${visitPath}/samples/new`]));
  expect((await kept(p)).every((k) => k.startsWith(visitPath))).toBe(true); // only this visit

  // The server answers with an error: the copy is shown (and kept), not an error page.
  const visitUrl = new RegExp(`${visitPath}$`);
  await p.context().route(visitUrl, (r) => r.fulfill({ status: 503, body: "Service unavailable" }));
  await p.reload();
  await expect(p.getByText(/No signal: showing what was loaded at/)).toBeVisible();
  await p.context().unroute(visitUrl);
  expect(await kept(p)).toContain(visitPath);

  // No signal: reopen the visit.
  await signal(p, false);
  await p.reload();
  await expect(p.getByText(/No signal: showing what was loaded at/)).toBeVisible();
  await expect(p.getByRole("heading", { name: /Air samples/ })).toBeVisible();
  await p.getByLabel("What happened").fill(NOTE);
  await p.getByRole("button", { name: "Add to log", exact: true }).click();
  await expect(p.getByText(/Log entry kept on this phone, not saved yet/)).toBeVisible();
  await shotOf(p, "01 visit opened with no signal");

  // Start a sample, still no signal, from the kept copy; the pump start waits.
  await p.goto(`${jobUrl}/visit/samples/new`);
  await expect(p.getByText(/No signal: showing what was loaded at/)).toBeVisible();
  const btn = (name) => p.getByRole("button", { name, exact: true });
  await p.getByRole("button", { name: /^BG ·/ }).click();
  await btn("PCM").click();
  await btn("Next").click();
  await p.getByLabel("Work area").fill("Kitchen");
  await p.getByLabel("Where is the sample?").fill("Center of kitchen");
  await btn("Next").click();
  await p.getByLabel("Pump flow (LPM)").fill("10.0");
  await btn("Next").click();
  await p.getByRole("button", { name: /^Start pump/ }).click();
  await expect(p.getByRole("region", { name: "Samples waiting to send" })).toBeVisible();
  await shotOf(p, "02 start a sample with no signal");

  // A screen never opened with signal: the plain "No signal" page, not the phone's error.
  await p.goto(jobUrl);
  await expect(p.getByRole("heading", { name: "No signal" })).toBeVisible();
  await shotOf(p, "03 never opened: no signal page");
  expect(await kept(p)).not.toContain(jobPath);

  // Back to the visit (copy), then signal: the screen reloads fresh and everything is sent.
  await p.goto(`${jobUrl}/visit`);
  await expect(p.getByRole("region", { name: "Waiting to send" }).getByText(/2 entries are kept on this phone/)).toBeVisible();
  await signal(p, true);
  await expect(p.getByText(/No signal: showing what was loaded at/)).toHaveCount(0, { timeout: 30000 });
  await expect(p.getByRole("region", { name: "Waiting to send" })).toHaveCount(0, { timeout: 30000 });
  const jobId = jobUrl.split("/jobs/")[1];
  const v = (await admin.from("visits").select("id").eq("job_id", jobId).single()).data;
  expect((await admin.from("visit_log").select("id").eq("visit_id", v.id).eq("body", NOTE)).data).toHaveLength(1);
  expect((await admin.from("air_samples").select("id").eq("visit_id", v.id)).data).toHaveLength(1);
  await expect(p.getByText(NOTE)).toBeVisible();
  await shotOf(p, "04 signal back: fresh and saved");

  // Stop the pump, then check out: the kept copy is deleted.
  await p.getByRole("button", { name: /^Stop pump · / }).first().click();
  await p.getByLabel("Pump flow now (LPM, post-sample check)").fill("10.0");
  await btn("Stop pump now").click();
  await expect(p.getByRole("button", { name: /^Stop pump · / })).toHaveCount(0, { timeout: 30000 });
  await p.getByRole("button", { name: "Check out" }).last().click();
  await p.waitForTimeout(1000);
  await p.getByRole("button", { name: "Check out now" }).evaluate((el) => el.scrollIntoView({ block: "center" }));
  await p.getByRole("button", { name: "Check out now" }).click();
  await p.waitForURL(/\/details/);
  expect(await kept(p)).toEqual([]);
  await p.context().close();
});

test.afterAll(async ({ browser }) => {
  await prepareRun(browser, TECH);
  if (jobUrl) await cancelTestJob(browser, jobUrl);
});
