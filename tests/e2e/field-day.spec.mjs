// The dry run's whole day (docs/launch/dry-run.md), as browser tests, one step after
// another on a new test job: the office sets the job up, the tech works the day on an
// iPhone-size screen (with two tabs, a double tap and lost signal along the way), the
// reviewer counts, signs the daily log from the Dashboard, and drafts, edits and signs
// the final report. At the end the job is cancelled ("automated test run") so it
// leaves the Dashboard. Test people and the Test firm only.
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { admin, signedInPage, SHOTS } from "./helpers.mjs";

const require = createRequire(import.meta.url);
const sharp = require("sharp");

const FIRM_NAME = "Test firm";
const ADMIN = "e2e.admin@example.test";
const REVIEWER = "e2e.reviewer@example.test";
const TECH = "e2e.tech1@example.test";
const RUN = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "");
const ADDRESS = `${RUN.slice(-4)} Automated Test Way, Testville, MD 20000`;
const OUT = path.join(SHOTS, "e2e", RUN);
const COMPUTER = { viewport: { width: 1280, height: 900 } };

test.describe.configure({ mode: "serial" });

let firmId;
let jobUrl;
let visitUrl; // the reviewer's /visits/<id> page
const shotOf = async (page, name) => {
  mkdirSync(OUT, { recursive: true });
  await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true });
};
const hhmm = (d = new Date()) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

test.beforeAll(async ({ browser }) => {
  const { data, error } = await admin.from("firms").select("id").eq("name", FIRM_NAME).single();
  if (error) throw new Error(`Test firm: ${error.message}`);
  firmId = data.id;
  // A tech has one open visit at a time: an earlier failed run's open visit would block check-in.
  const tech = await admin.from("profiles").select("id").eq("email", TECH).single();
  const open = await admin.from("visits").select("id, jobs(address)").eq("user_id", tech.data.id).is("checked_out_at", null);
  const stale = (open.data ?? []).filter((v) => !/Automated Test Way/.test(v.jobs?.address ?? ""));
  if (stale.length) throw new Error(`The test tech is checked in elsewhere (${stale.map((v) => v.jobs?.address).join(", ")}): check out first`);
  // An earlier run that stopped half-way: check out of its visit (in the app, as the tech) and cancel its job.
  for (const v of open.data ?? []) {
    const visit = await admin.from("visits").select("job_id").eq("id", v.id).single();
    const url = `/firms/${firmId}/jobs/${visit.data.job_id}`;
    const p = await signedInPage(browser, TECH);
    await p.goto(`${url}/visit`);
    await p.getByRole("button", { name: "Check out" }).last().click();
    await p.getByRole("button", { name: "Check out now" }).click();
    await p.waitForURL(/\/details/);
    await p.context().close();
    await cancelJob(browser, url);
  }
});

test("office: a new job, material confirmed, tech assigned, notices, active", async ({ browser }) => {
  const p = await signedInPage(browser, ADMIN, COMPUTER);
  await p.goto(`/firms/${firmId}/jobs/new`);
  await p.selectOption("#jobType", "asbestos_monitoring");
  await p.fill("#clientName", "Automated Test Abatement Co (test)");
  await p.getByLabel("Job address").fill(ADDRESS);
  await p.getByLabel("State (sets the rules)").fill("MD");
  await p.getByRole("button", { name: "Create job" }).click();
  await p.waitForURL(/\/jobs\/[0-9a-f-]{36}/);
  jobUrl = p.url().split("?")[0];
  await p.getByLabel("Work area").fill("Kitchen");
  await p.getByLabel("Material", { exact: true }).fill("Floor tile and mastic, 9x9");
  await p.getByLabel("Locations").fill("Kitchen floor");
  await p.getByLabel("Asbestos type and %").fill("3% chrysotile");
  await p.selectOption("#category", { index: 2 });
  await p.getByLabel("Quantity").fill("150");
  await p.selectOption("#unit", "SF");
  await p.getByRole("button", { name: "Add material" }).click();
  await expect(p.getByText("Material added.")).toBeVisible();
  await p.getByLabel("NESHAP / DEQ notice date").fill("2026-12-20");
  await p.getByLabel("Permit numbers").fill("AUTO-TEST-001 (test)");
  await p.getByRole("button", { name: "Save notifications" }).click();
  await expect(p.getByText("Notifications saved.")).toBeVisible();
  const people = await p.locator("#assignUser option").allTextContents();
  await p.selectOption("#assignUser", { index: people.findIndex((t) => /Tech One/.test(t)) });
  await p.getByRole("button", { name: "Assign" }).click();
  await expect(p.getByText("Person assigned.")).toBeVisible();
  await p.getByRole("button", { name: /^Confirm/ }).first().click();
  await expect(p.getByText("Material confirmed.")).toBeVisible();
  await p.getByRole("button", { name: "Mark job active" }).click();
  await expect(p.getByText("Job status updated.")).toBeVisible();
  await expect(p.getByText("Not confirmed")).toHaveCount(0);
  await shotOf(p, "01 office job set up");
  await p.context().close();
});

test("phone: check in from two tabs at once makes one visit", async ({ browser }) => {
  const a = await signedInPage(browser, TECH);
  const b = await a.context().newPage();
  await a.goto(`${jobUrl}/visit`);
  await b.goto(`${jobUrl}/visit`);
  await Promise.all([a.getByRole("button", { name: "Check in", exact: true }).click(), b.getByRole("button", { name: "Check in", exact: true }).click()]);
  await a.waitForTimeout(3000);
  const jobId = jobUrl.split("/jobs/")[1];
  const { data } = await admin.from("visits").select("id").eq("job_id", jobId);
  expect(data).toHaveLength(1);
  await a.reload();
  await expect(a.getByRole("button", { name: "Check in", exact: true })).toHaveCount(0);
  await shotOf(a, "02 phone checked in");
  await a.context().close();
});

test("phone: briefing, scope, failing manometer, re-check, authorize work", async ({ browser }) => {
  const p = await signedInPage(browser, TECH);
  const btn = (name) => p.getByRole("button", { name, exact: true });
  const visit = `${jobUrl}/visit`;
  await p.goto(`${visit}/setup`);
  await p.getByRole("button", { name: /Kitchen/ }).first().click();
  await p.getByPlaceholder("Supervisor's name").fill("Sam Supervisor (test)");
  await expect(p.getByPlaceholder("Supervisor's name")).toHaveValue("Sam Supervisor (test)");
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
  await p.getByRole("button", { name: /Floor tile and mastic/ }).click();
  await p.getByRole("button", { name: /Next: how it's removed/ }).click();
  await p.getByRole("button", { name: "Wet scraping, hand tools" }).click();
  await p.getByRole("button", { name: "Save today's scope" }).click();
  await btn("Yes").first().click();
  await p.getByLabel("Number of workers").fill("3");
  await btn("Next").click();
  for (let k = 2; k <= 5; k++) {
    const oks = btn("OK");
    for (let i = 0; i < (await oks.count()); i++) await oks.nth(i).click();
    await btn("Next").click();
  }
  // A failing reading stops work (CLAUDE.md: -0.020 or more negative passes).
  await p.getByLabel("Manometer (in. w.c.)").fill("-0.012");
  await btn("Next").click();
  await shotOf(p, "03 phone work stopped");
  await p.getByRole("button", { name: "Save: work stopped" }).click();
  await p.waitForTimeout(1500);
  await p.goto(`${visit}/setup?area=Kitchen&step=recheck`);
  await p.getByLabel("What caused it").fill("Exhaust hose came off the machine");
  await p.getByLabel("What was fixed").fill("Hose reattached and taped");
  await btn("Next").click();
  await p.getByLabel("Manometer (in. w.c.)").fill("-0.025");
  await btn("Next").click();
  await p.getByRole("button", { name: "Authorize work" }).click();
  await p.waitForTimeout(1500);
  await p.goto(visit);
  await btn("Abatement").click();
  await btn("Save today's work").click();
  await p.waitForTimeout(1500);
  await shotOf(p, "04 phone setup done");
  await p.context().close();
});

test("phone: field blank, background with drifting flow, photo, notes (double tap, earlier, no signal)", async ({ browser }) => {
  const p = await signedInPage(browser, TECH);
  const btn = (name) => p.getByRole("button", { name, exact: true });
  const visit = `${jobUrl}/visit`;
  // Field blank.
  await p.goto(`${visit}/samples/new`);
  await p.getByRole("button", { name: /^FB ·/ }).click();
  await btn("PCM").click();
  await btn("Next").click();
  await p.getByRole("button", { name: /Kitchen/ }).first().click();
  await p.getByLabel("Where is the sample?").fill("Field blank");
  await btn("Next").click();
  await p.getByRole("button", { name: /^Save field blank/ }).click();
  await p.waitForURL(/\/visit$/);
  // Background: start pump.
  await p.goto(`${visit}/samples/new`);
  await p.getByRole("button", { name: /^BG ·/ }).click();
  await btn("PCM").click();
  await btn("Next").click();
  await p.getByRole("button", { name: /Kitchen/ }).first().click();
  await p.getByLabel("Where is the sample?").fill("Center of kitchen");
  await btn("Next").click();
  await p.getByLabel("Pump flow (LPM)").fill("10.0");
  await btn("Calibrated now").click();
  await btn("Next").click();
  await p.getByRole("button", { name: /^Start pump/ }).click();
  await p.waitForURL(/\/visit$/);
  const pumpStartMinute = Math.floor(Date.now() / 60000);

  // A photo, with the time it was taken in the file (location data is stripped).
  mkdirSync(OUT, { recursive: true });
  const now = new Date();
  const z = (n) => String(n).padStart(2, "0");
  const stamp = `${now.getFullYear()}:${z(now.getMonth() + 1)}:${z(now.getDate())} ${z(now.getHours())}:${z(now.getMinutes())}:${z(now.getSeconds())}`;
  const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900"><rect width="1200" height="900" fill="#8a9a8a"/><text x="600" y="460" font-size="60" text-anchor="middle" font-family="Arial">Automated test photo</text></svg>`);
  const photo = path.join(OUT, "photo.jpg");
  writeFileSync(photo, await sharp(svg).jpeg().withExif({ IFD0: { DateTime: stamp }, IFD2: { DateTimeOriginal: stamp } }).toBuffer());
  await p.goto(`${visit}/photos/new`);
  await p.locator('input[type="file"]').setInputFiles(photo);
  await btn("Next").click();
  await p.fill("#photoWhere", "Kitchen floor during removal");
  await p.getByRole("button", { name: "Kitchen" }).first().click();
  const keep = p.getByRole("button", { name: /Keep a copy on this phone/ });
  if ((await keep.getAttribute("aria-pressed")) === "true") await keep.click();
  if (await p.locator("#photoTime").count()) {
    await p.locator("#photoTime").fill(hhmm());
    await p.fill("#photoReason", "Automated test photo");
  }
  await btn("Save photo").click();
  await p.waitForURL(/\/visit$/);

  // A note, tapped twice fast: one line in the log.
  const jobId = jobUrl.split("/jobs/")[1];
  const lines = async (text) => {
    const v = await admin.from("visits").select("id").eq("job_id", jobId).single();
    const { data } = await admin.from("visit_log").select("id").eq("visit_id", v.data.id).eq("body", text);
    return data.length;
  };
  const note = "Crew removing floor tile with wet methods. Waste bagged in 6-mil poly.";
  await p.getByLabel("What happened").fill(note);
  await btn("Add to log").dblclick();
  await expect(p.getByText(/Log entry saved at/)).toBeVisible();
  expect(await lines(note)).toBe(1);

  // A note entered later, with its time and reason.
  const later = "Supervisor briefing held at the truck before check-in.";
  await p.getByLabel("What happened").fill(later);
  await p.getByText("This happened earlier", { exact: true }).click();
  // A time after check-in (to the minute) and not in the future: wait for the next minute if needed.
  const v = await admin.from("visits").select("checked_in_at").eq("job_id", jobId).single();
  const inMinute = Math.floor(Date.parse(v.data.checked_in_at) / 60000);
  while (Math.floor(Date.now() / 60000) <= inMinute) await p.waitForTimeout(2000);
  await p.locator("#noteTime").fill(hhmm());
  await p.locator("#noteReason").fill("No signal in the basement");
  await btn("Add to log").click();
  await expect(p.getByText(/Log entry saved at/)).toBeVisible();
  expect(await lines(later)).toBe(1);

  // No signal: "Not saved", the text is kept; signal back, Retry: saved once.
  const offline = "Bagged waste moved to the dumpster.";
  await p.getByLabel("What happened").fill(offline);
  await p.context().setOffline(true);
  await btn("Add to log").click();
  await expect(p.getByRole("alert").filter({ hasText: /Not saved/ })).toBeVisible();
  await expect(p.getByLabel("What happened")).toHaveValue(offline);
  await shotOf(p, "05 phone not saved");
  await p.context().setOffline(false);
  await btn("Retry").click();
  await expect(p.getByText(/Log entry saved at/)).toBeVisible();
  expect(await lines(offline)).toBe(1);

  // Stop the background pump with a post flow 6% off the pre flow: flagged for the reviewer.
  // Minutes come from the taps, to the minute: stop in a later minute than the start.
  while (Math.floor(Date.now() / 60000) <= pumpStartMinute) await p.waitForTimeout(2000);
  await p.getByRole("button", { name: /^Stop pump · / }).first().click();
  await p.getByLabel("Pump flow now (LPM, post-sample check)").fill("10.6");
  await p.getByRole("button", { name: "Stop pump now" }).click();
  await p.waitForTimeout(2000);
  await p.goto(visit);
  await expect(p.getByText(/Flow changed 6% \(10\.0 to 10\.6 LPM\), over the 5% limit/).first()).toBeVisible();
  await shotOf(p, "06 phone samples");
  await p.context().close();
});

test("phone: check out, visit details, the daily log preview", async ({ browser }) => {
  const p = await signedInPage(browser, TECH);
  await p.goto(`${jobUrl}/visit`);
  await p.getByRole("button", { name: "Check out" }).last().click();
  await p.getByRole("button", { name: "Check out now" }).click();
  await p.waitForURL(/\/details/);
  await p.getByRole("button", { name: "No lunch" }).click();
  const nones = p.getByRole("button", { name: "None", exact: true });
  await nones.nth(0).click();
  await nones.nth(1).click();
  await p.getByRole("button", { name: /Save visit details/ }).click();
  await p.waitForURL(/\/visits\/[0-9a-f-]{36}([?#].*)?$/);
  visitUrl = p.url().split("?")[0].split("#")[0];
  await expect(p.getByText(/Asbestos Monitoring Project Daily Log|Daily log/i).first()).toBeVisible();
  await shotOf(p, "07 phone day closed");
  await p.context().close();
});

test("office: count the samples, sign the daily log from the Dashboard", async ({ browser }) => {
  const p = await signedInPage(browser, REVIEWER, COMPUTER);
  await p.goto(visitUrl);
  await expect(p.getByRole("heading", { name: /Air samples/ })).toBeVisible();
  const enter = p.getByRole("button", { name: /^Enter count · / });
  await expect(enter).toHaveCount(2); // the field blank and the background
  for (;;) {
    const left = await enter.count();
    if (!left) break;
    await enter.first().click();
    await p.getByLabel("Fibers counted").fill("0");
    await p.getByLabel("Fields counted").fill("100");
    await p.getByRole("button", { name: "Save count" }).click();
    // Saved only when the server confirms: the form closes and that sample shows its count.
    await expect(p.getByRole("button", { name: /Save count|Saving/ })).toHaveCount(0, { timeout: 30000 });
    await expect(enter).toHaveCount(left - 1);
  }
  await p.goto(`/firms/${firmId}`);
  const item = p.getByRole("link", { name: new RegExp(`Sign the daily log: ${ADDRESS.split(",")[0]}`) });
  await expect(item).toBeVisible();
  await shotOf(p, "08 office dashboard sign item");
  await item.click();
  await expect(p).toHaveURL(/from=dashboard#sign$/);
  await expect(p.getByRole("link", { name: "← Dashboard" })).toBeVisible();
  await p.getByRole("button", { name: "Sign the daily log" }).click();
  await p.getByRole("button", { name: /^Sign as/ }).click();
  await expect(p.getByText(/Signed by/).first()).toBeVisible({ timeout: 30000 });
  // The signed copy downloads (Word and PDF).
  for (const format of ["Word", "PDF"]) {
    const link = p.locator("#sign").getByRole("link", { name: format, exact: true }).first();
    const res = await p.request.get(await link.getAttribute("href"));
    expect(res.status(), `${format} download`).toBe(200);
  }
  await shotOf(p, "09 office daily log signed");
  await p.context().close();
});

test("office: final report letter, OneField (AI) draft, one edit, sign from the Dashboard", async ({ browser }) => {
  const p = await signedInPage(browser, REVIEWER, COMPUTER);
  await p.goto(`${jobUrl}/report`);
  await p.getByLabel("Report date").fill("2026-12-28");
  await p.getByLabel("To (one line each").fill("Pat Client, Project Manager\nAutomated Test Abatement Co (test)\n1 Test Way\nTestville, MD 20000");
  await p.getByLabel("Greeting").fill("Dear Pat Client:");
  await p.getByLabel("The area").fill("the kitchen");
  await p.getByRole("button", { name: "Save the letter" }).click();
  await expect(p.getByText("Saved.", { exact: true })).toBeVisible({ timeout: 30000 });
  await p.goto(`${jobUrl}/report`);
  await p.getByRole("button", { name: /Draft the description with OneField/ }).click();
  await expect(p.getByRole("button", { name: "Edit the text" }).first()).toBeVisible({ timeout: 120000 });
  // One edit by a person.
  await p.goto(`${jobUrl}/report`);
  await p.getByRole("button", { name: "Edit the text" }).first().click();
  const box = p.locator('textarea[id^="t-"]').first();
  await box.fill(`${await box.inputValue()} The work area was left broom clean.`);
  await p.getByRole("button", { name: "Save the text" }).click();
  await expect(p.getByText("The work area was left broom clean.").first()).toBeVisible({ timeout: 30000 });
  // The Dashboard lists it to sign and opens its Sign panel.
  await p.goto(`/firms/${firmId}`);
  const item = p.getByRole("link", { name: new RegExp(`Sign the final report: ${ADDRESS.split(",")[0]}`) });
  await expect(item).toBeVisible();
  await item.click();
  await expect(p).toHaveURL(/report\?from=dashboard#sign$/);
  await p.getByRole("button", { name: "Sign the final report" }).click();
  await p.getByRole("button", { name: /^Sign as/ }).click();
  await expect(p.locator("#sign").getByText(/^Signed by/)).toBeVisible({ timeout: 30000 });
  for (const format of ["Word", "PDF"]) {
    const link = p.locator("#sign").getByRole("link", { name: format, exact: true }).first();
    const res = await p.request.get(await link.getAttribute("href"));
    expect(res.status(), `${format} download`).toBe(200);
  }
  await shotOf(p, "10 office final report signed");
  await p.goto(`/firms/${firmId}`);
  // Signed: no sign item left for this job (its sampling shortfall item stays: one background, no area samples).
  await expect(p.getByText(new RegExp(`Sign the (daily log|final report).*${ADDRESS.split(",")[0]}`))).toHaveCount(0);
  await p.context().close();
});

test.afterAll(async ({ browser }) => {
  if (jobUrl) await cancelJob(browser, jobUrl);
});

/** Cancel a run's job (it has a visit, so it can't be deleted): it leaves the Dashboard. */
async function cancelJob(browser, url) {
  const p = await signedInPage(browser, ADMIN, COMPUTER);
  await p.goto(url);
  const reason = p.locator("#cancelReason");
  if (await reason.count()) {
    await reason.fill("Automated test run");
    await p.getByRole("button", { name: "Cancel job", exact: true }).click();
    await p.waitForTimeout(2000);
  }
  await p.context().close();
}
