// Offline step A (owner, 2026-12-31) on a phone: with no signal, check in and a note
// wait on the phone ("Waiting for signal", never "Saved") and are sent by themselves
// when signal comes back, with the tap times. Then, with saves cut off but pages still
// loading: Start pump and Stop pump wait, are still there after a reload, sign-out is
// blocked, and they're sent in order with their tap times. Test people only; the run's
// job is cancelled at the end.
import { mkdirSync } from "node:fs";
import path from "node:path";
import { devices, expect, test } from "@playwright/test";
import { admin, signedInPage, SHOTS } from "./helpers.mjs";
import { cancelTestJob, createTestJob, prepareRun, TEST_JOB_STREET } from "./test-jobs.mjs";

const ADMIN = "e2e.admin@example.test";
const TECH = "e2e.tech1@example.test";
const RUN = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "");
const OUT = path.join(SHOTS, "offline-a", RUN);
const COMPUTER = { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 900 } };
const NOTE = "No signal in the basement: crew wetting the floor tile (test).";

let jobUrl;
const shotOf = async (page, name) => {
  mkdirSync(OUT, { recursive: true });
  await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true });
};
/** The entries waiting on the phone, as kept in its storage. */
const waiting = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("onefield.outbox") ?? "[]"));
/** Saves can't reach the server (a server action is a POST with a Next-Action header); pages still load. */
const cutSaves = (p) => p.route("**/*", (r) => (r.request().method() === "POST" && r.request().headers()["next-action"] ? r.abort("internetdisconnected") : r.continue()));

test.describe.configure({ mode: "serial" });

test.beforeAll(async ({ browser }) => {
  const firmId = await prepareRun(browser, TECH);
  const p = await signedInPage(browser, ADMIN, COMPUTER);
  jobUrl = await createTestJob(p, firmId, `${RUN} ${TEST_JOB_STREET} (no signal), Testville, MD 20000`);
});

test("phone, no signal: check in and a note wait on the phone, then send by themselves with the tap times", async ({ browser }) => {
  const p = await signedInPage(browser, TECH);
  const jobId = jobUrl.split("/jobs/")[1];
  await p.goto(`${jobUrl}/visit`);
  await p.context().setOffline(true);

  await p.getByRole("button", { name: "Check in", exact: true }).click();
  await expect(p.getByText(/Your check-in is kept on this phone, not saved yet/)).toBeVisible();
  await p.getByLabel("What happened").fill(NOTE);
  await p.getByRole("button", { name: "Add to log", exact: true }).click();
  await expect(p.getByText(/Log entry kept on this phone, not saved yet/)).toBeVisible();
  await expect(p.getByLabel("What happened")).toHaveValue("");
  const panel = p.getByRole("region", { name: "Waiting to send" });
  await expect(panel.getByText(/2 entries are kept on this phone/)).toBeVisible();
  await expect(p.getByText(/saved at/)).toHaveCount(0); // never "Saved" while waiting
  await shotOf(p, "01 no signal: check-in and note waiting");
  const [inTap, noteTap] = (await waiting(p)).map((w) => w.request.tappedAt);
  expect((await admin.from("visits").select("id").eq("job_id", jobId)).data).toHaveLength(0);

  // A little later, signal comes back: both are sent, in order, with the times tapped.
  await p.waitForTimeout(3000);
  await p.context().setOffline(false);
  await expect(p.getByRole("heading", { name: /Air samples/ })).toBeVisible({ timeout: 30000 });
  await expect(panel).toHaveCount(0);
  expect(await waiting(p)).toEqual([]);
  const v = (await admin.from("visits").select("id, checked_in_at, checked_in_saved_at").eq("job_id", jobId).single()).data;
  expect(Date.parse(v.checked_in_at)).toBe(Date.parse(inTap));
  expect(Date.parse(v.checked_in_saved_at) - Date.parse(inTap)).toBeGreaterThan(2500); // sent later than tapped
  const line = (await admin.from("visit_log").select("at").eq("visit_id", v.id).eq("body", NOTE)).data;
  expect(line).toHaveLength(1);
  expect(Date.parse(line[0].at)).toBe(Date.parse(noteTap));
  await expect(p.getByText(NOTE)).toBeVisible();
  await shotOf(p, "02 signal back: saved");
  await p.context().close();
});

test("phone, saves cut off: Start and Stop pump wait, survive a reload, block sign-out, then send in order", async ({ browser }) => {
  const p = await signedInPage(browser, TECH);
  const btn = (name) => p.getByRole("button", { name, exact: true });
  await cutSaves(p);
  await p.goto(`${jobUrl}/visit/samples/new`);
  await p.getByRole("button", { name: /^BG ·/ }).click();
  await btn("PCM").click();
  await btn("Next").click();
  await p.getByLabel("Work area").fill("Kitchen");
  await p.getByLabel("Where is the sample?").fill("Center of kitchen");
  await btn("Next").click();
  await p.getByLabel("Pump flow (LPM)").fill("10.0");
  await btn("Next").click();
  await p.getByRole("button", { name: /^Start pump/ }).click();
  const samples = p.getByRole("region", { name: "Samples waiting to send" });
  await expect(samples.getByText(/Start pump · BG · Kitchen · Center of kitchen/)).toBeVisible();
  await expect(samples.getByText(/The sample ID comes when it's sent/)).toBeVisible();
  await shotOf(p, "03 start pump waiting");

  // Stopped in a later minute (minutes come from the taps).
  const startMinute = Math.floor(Date.now() / 60000);
  while (Math.floor(Date.now() / 60000) <= startMinute) await p.waitForTimeout(2000);
  await samples.getByRole("button", { name: "Stop pump · (ID when sent)" }).click();
  await p.getByLabel("Pump flow now (LPM, post-sample check)").fill("10.0");
  await btn("Stop pump now").click();
  await expect(samples.getByText(/stopped at .*kept on this phone, not saved yet/)).toBeVisible();

  // Still there after a reload, on the visit screen; Send now can't get through yet.
  await p.goto(`${jobUrl}/visit`);
  const panel = p.getByRole("region", { name: "Waiting to send" });
  await expect(panel.getByText(/2 entries are kept on this phone/)).toBeVisible();
  await btn("Send now").click();
  await expect(btn("Send now")).toBeEnabled();
  await expect(panel.getByText(/2 entries are kept on this phone/)).toBeVisible();
  await shotOf(p, "04 after a reload: still waiting");
  const [startTap, stopTap] = (await waiting(p)).map((w) => w.request.tappedAt);

  // Sign-out is blocked while they wait (it would delete them).
  await p.goto("/");
  await btn("Sign out").click();
  await expect(p.getByRole("alert").filter({ hasText: /2 entries haven't been sent yet/ })).toBeVisible();
  await expect(btn("Sign out")).toBeVisible();
  await shotOf(p, "05 sign-out blocked");

  // Saves get through again: opening the visit sends them, start before stop.
  await p.unroute("**/*");
  await p.goto(`${jobUrl}/visit`);
  await expect(panel).toHaveCount(0, { timeout: 30000 });
  await expect(p.getByRole("region", { name: "Samples waiting to send" })).toHaveCount(0);
  const jobId = jobUrl.split("/jobs/")[1];
  const s = (await admin.from("air_samples").select("sample_code, started_at, stopped_at, flow_post_lpm").eq("job_id", jobId).single()).data;
  expect(Date.parse(s.started_at)).toBe(Date.parse(startTap));
  expect(Date.parse(s.stopped_at)).toBe(Date.parse(stopTap));
  await expect(p.getByText(s.sample_code).first()).toBeVisible();
  await shotOf(p, "06 sent: sample saved with its ID");
  await p.context().close();
});

test.afterAll(async ({ browser }) => {
  await prepareRun(browser, TECH); // checks the tech out and cancels this run's job
  if (jobUrl) await cancelTestJob(browser, jobUrl);
});
