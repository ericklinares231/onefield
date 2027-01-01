// Offline step B2 (owner, 2027-01-01) on a phone: checked in with signal, then none.
// 1. The whole morning setup goes through on the phone: briefing, scope, a failing
//    reading stops work, a reload keeps the place, a passing re-check authorizes work
//    ("not sent yet", never "saved"); with signal it's all sent, in order, with tap times.
// 2. A briefing the server turns down: what builds on it is held, work is shown as not
//    authorized, the check-out waits; removed, the rest goes on. Test people only.
import { mkdirSync } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { devices, expect, test } from "@playwright/test";
import { admin, signedInPage, SHOTS } from "./helpers.mjs";
import { cancelTestJob, createTestJob, prepareRun, TEST_JOB_STREET } from "./test-jobs.mjs";

const ADMIN = "e2e.admin@example.test";
const TECH = "e2e.tech1@example.test";
const RUN = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "");
const OUT = path.join(SHOTS, "offline-b2", RUN);
const COMPUTER = { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 900 } };
const SERVER = /^https?:\/\/localhost:3000\//;

let jobUrl;
let jobId;
let p; // the tech's phone, the same one all through
const shotOf = async (name) => {
  mkdirSync(OUT, { recursive: true });
  await p.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true });
};
/** No signal for the page and for the service worker (as in offline-screens.spec.mjs). */
async function signal(on) {
  if (on) await p.context().unroute(SERVER);
  else await p.context().route(SERVER, (r) => r.abort("internetdisconnected"));
  await p.context().setOffline(!on);
}
const kept = () => p.evaluate(async () => (await (await caches.open("onefield-visit")).keys()).map((r) => new URL(r.url).pathname));
const rows = async (table, columns) => {
  const { data, error } = await admin.from(table).select(columns).eq("job_id", jobId).order("at");
  if (error) throw new Error(`${table}: ${error.message}`);
  return data;
};
const btn = (name) => p.getByRole("button", { name, exact: true });

async function briefing() {
  await p.getByRole("textbox", { name: "Abatement supervisor's name" }).fill("Sam Supervisor (test)");
  await btn("Next").click();
  await btn("Full containment").click();
  await btn("Three-stage decon").click();
  await btn("Next").click();
  await p.getByRole("textbox").first().fill("1");
  await btn("Exhaust to the exterior").click();
  await btn("Next").click();
  await btn("Half-mask with HEPA cartridges").click();
  await btn("Yes").click();
  await btn("Next").click();
  await btn("No").click();
  await p.getByRole("button", { name: /Save briefing/ }).click();
}
/** Crew and checklist, up to the manometer reading. */
async function inspection(reading) {
  await btn("Yes").first().click();
  await p.getByLabel("Number of workers").fill("3");
  await btn("Next").click();
  while (!(await p.getByLabel("Manometer (in. w.c.)").count())) await btn("Next").click();
  await p.getByLabel("Manometer (in. w.c.)").fill(reading);
  await btn("Next").click();
}

test.describe.configure({ mode: "serial" });

test.beforeAll(async ({ browser }) => {
  const firmId = await prepareRun(browser, TECH);
  const office = await signedInPage(browser, ADMIN, COMPUTER);
  jobUrl = await createTestJob(office, firmId, `${RUN} ${TEST_JOB_STREET} (setup, no signal), Testville, MD 20000`);
  jobId = new URL(jobUrl, "http://x").pathname.split("/").pop();
  await office.context().close();
  p = await signedInPage(browser, TECH);
  p.setDefaultTimeout(30000);
  await p.goto(`${jobUrl}/visit`);
  await p.evaluate(() => navigator.serviceWorker.ready);
  await btn("Check in").click();
  await expect(p.getByRole("heading", { name: /Air samples/ })).toBeVisible({ timeout: 30000 });
  await expect.poll(kept, { timeout: 30000 }).toContain(`${new URL(jobUrl, "http://x").pathname}/visit/setup`);
});

test("no signal: briefing, scope, work stopped, re-check and Authorize work wait on the phone, then send in order", async () => {
  await signal(false);
  await p.getByRole("link", { name: "Start morning setup" }).click();
  await expect(p.getByText(/No signal: showing what was loaded at/)).toBeVisible({ timeout: 30000 });
  await p.getByRole("button", { name: /Kitchen/ }).first().click();
  await briefing();
  await p.getByRole("button", { name: /Floor tile and mastic/ }).click();
  await p.getByRole("button", { name: /Next: how it's removed/ }).click();
  await btn("Wet scraping, hand tools").click();
  await btn("Save today's scope").click();
  // Half-way: the phone reloads and comes back to the inspection.
  await p.reload();
  await expect(p.getByText("Step 3 of 3 · Pre-work inspection")).toBeVisible();
  await inspection("-0.012");
  await expect(btn("Authorize work to start")).toHaveCount(0);
  await btn("Save: work stopped").click();
  await expect(p.getByText(/Kitchen: work stopped/)).toBeVisible();
  await shotOf("01 work stopped, no signal");

  await p.getByRole("link", { name: "Fix and check again", exact: true }).click();
  await p.getByLabel("What caused it").fill("Exhaust hose came off the machine");
  await p.getByLabel("What was fixed").fill("Hose reattached and taped");
  await btn("Next").click();
  await p.getByLabel("Manometer (in. w.c.)").fill("-0.025");
  await btn("Next").click();
  await btn("Authorize work").click();
  await expect(p.getByText(/Kitchen: work authorized on this phone at .* not sent yet/)).toBeVisible();
  await expect(p.getByText("Kitchen is set up.")).toHaveCount(0);
  // Nothing on the screen says saved: no green "done", no "Saved", no tick.
  await expect(p.getByText(/^Saved|✓/)).toHaveCount(0);
  await expect(p.getByText(/Work authorized on this phone at .* after a re-check, not sent yet/)).toBeVisible();
  await shotOf("02 authorized on this phone, not sent yet");

  // The list of work areas says so too.
  await p.getByRole("link", { name: "Set up another work area" }).click();
  await expect(p.getByText(/Done · work authorized · on this phone, not sent yet/)).toBeVisible();
  await p.getByRole("link", { name: /Kitchen/ }).click();

  // The visit screen says so too, and nothing has reached the server.
  await p.getByRole("link", { name: "Back to today's visit" }).click();
  await expect(p.getByText(/work authorized · on this phone, not sent yet/)).toBeVisible({ timeout: 30000 });
  await shotOf("03 visit screen, no signal");
  expect(await rows("visit_briefings", "id, at")).toHaveLength(0);

  const before = new Date().toISOString();
  await signal(true);
  await expect.poll(async () => (await rows("work_rechecks", "id, at")).length, { timeout: 30000 }).toBe(1);
  const [b] = await rows("visit_briefings", "work_area, at, entered_later");
  const [s] = await rows("visit_scopes", "at");
  const [i] = await rows("pre_work_inspections", "at, manometer_reading, work_authorized, entered_later");
  const [r] = await rows("work_rechecks", "at, manometer_reading, work_authorized");
  expect(b).toMatchObject({ work_area: "Kitchen", entered_later: false });
  expect(i).toMatchObject({ work_authorized: false, entered_later: false });
  expect(Number(i.manometer_reading)).toBe(-0.012);
  expect(r.work_authorized).toBe(true);
  // The times are the taps, in order, all before signal came back.
  const times = [b.at, s.at, i.at, r.at, before].map((t) => Date.parse(t));
  expect(times).toEqual([...times].sort((x, y) => x - y));
  await expect(p.getByText(/on this phone, not sent yet/)).toHaveCount(0, { timeout: 30000 });
  await p.goto(`${jobUrl}/visit/setup?area=Kitchen`);
  await expect(p.getByText("Kitchen is set up.")).toBeVisible();
});

test("a briefing the server turns down holds the rest: work not authorized, check-out waits, removing it lets things go on", async () => {
  await expect.poll(kept, { timeout: 30000 }).toContain(`${new URL(jobUrl, "http://x").pathname}/visit/setup`);
  await signal(false);
  await p.goto(`${jobUrl}/visit/setup`);
  await p.getByLabel(/type another work area|^Work area$/).fill("Garage");
  await btn("Start: Garage").click();
  await briefing();
  await p.getByRole("link", { name: "Skip for now" }).click();
  await inspection("-0.030");
  await btn("Authorize work to start").click();
  await expect(p.getByText(/Garage: work authorized on this phone/)).toBeVisible();

  // Meanwhile a briefing for the same work area got in some other way: the phone's is turned down.
  const { data: kitchen } = await admin.from("visit_briefings").select("*").eq("job_id", jobId).single();
  const { error } = await admin.from("visit_briefings").insert({ ...kitchen, id: randomUUID(), work_area: "Garage" });
  if (error) throw new Error(`the other briefing: ${error.message}`);
  await signal(true);
  await expect(p.getByText("Work isn't authorized.")).toBeVisible({ timeout: 30000 });
  await expect(p.getByText(/There's already a briefing for "Garage"/)).toBeVisible();
  await expect(p.getByText(/work authorized on this phone/)).toHaveCount(0);
  // Everything entered can still be read, to enter it again.
  await expect(p.getByText("Crew licensed, 3 workers")).toBeVisible();
  await expect(p.getByText(/Containment: Full containment/)).toBeVisible();
  await shotOf("04 briefing turned down, work not authorized");

  // Check-out waits behind it (after check-out the visit takes no more entries).
  await p.goto(`${jobUrl}/visit`);
  await expect(p.getByText("Work isn't authorized.")).toBeVisible();
  await p.getByRole("button", { name: "Check out" }).last().click();
  await p.waitForTimeout(1000);
  await btn("Check out now").evaluate((el) => el.scrollIntoView({ block: "center" }));
  await btn("Check out now").click();
  await expect(p.getByText(/Some of morning setup wasn't saved/)).toBeVisible();
  await shotOf("05 check-out waits");
  const visits = async () => (await admin.from("visits").select("checked_out_at").eq("job_id", jobId)).data;
  expect((await visits())[0].checked_out_at).toBeNull();

  // Removed: the inspection goes, is turned down for its own reason, and is removed too; then the check-out.
  for (let k = 0; k < 2; k++) {
    await p.getByRole("button", { name: "Remove it…" }).first().click();
    await btn("Yes, remove it from this phone").click();
    if (k === 0) await expect(p.getByText(/Save the supervisor briefing for this work area first/)).toBeVisible({ timeout: 30000 });
  }
  await p.waitForURL(/\/details/, { timeout: 30000 });
  expect((await visits())[0].checked_out_at).not.toBeNull();
  expect(await rows("pre_work_inspections", "id, at")).toHaveLength(1); // the Kitchen's
  expect(await kept()).toEqual([]);
});

test("a check-out sent while morning setup is open: on to visit details, nothing of the visit left on the phone", async () => {
  // A second visit to the same job.
  await p.goto(`${jobUrl}/visit`);
  await btn("Check in").click();
  await expect(p.getByRole("heading", { name: /Air samples/ })).toBeVisible();
  await expect.poll(kept, { timeout: 30000 }).toContain(`${new URL(jobUrl, "http://x").pathname}/visit/setup`);
  await signal(false);
  await p.getByRole("button", { name: "Check out" }).last().click();
  await p.waitForTimeout(1000);
  await btn("Check out now").evaluate((el) => el.scrollIntoView({ block: "center" }));
  await btn("Check out now").click();
  await expect(p.getByText(/Checked out at/)).toBeVisible();
  await p.getByRole("link", { name: "Start morning setup" }).click();
  await expect(p.getByRole("heading", { name: "Morning setup" })).toBeVisible();
  await expect(p.getByText("Waiting to send")).toBeVisible();
  await signal(true);
  await p.waitForURL(/\/details/);
  await expect.poll(kept).toEqual([]);
  expect(await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("onefield.draft.") || k === "onefield.outbox"))).toEqual([]);
});

test.afterAll(async ({ browser }) => {
  if (p) await p.context().close();
  if (jobUrl) {
    await prepareRun(browser, TECH);
    await cancelTestJob(browser, jobUrl);
  }
});
