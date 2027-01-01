// Spoken notes (owner, 2026-12-31) on a phone, with a pretend microphone: the tech taps
// Speak, the words go into the note box, the note saves marked spoken; a typed note
// saves unmarked; the tech's visit page and the reviewer's visit page show "Spoken".
// At the end the tech checks out and the run's job is cancelled. Test people only.
import { mkdirSync } from "node:fs";
import path from "node:path";
import { devices, expect, test } from "@playwright/test";
import { admin, signedInPage, SHOTS } from "./helpers.mjs";
import { cancelTestJob, createTestJob, prepareRun, TEST_JOB_STREET } from "./test-jobs.mjs";

const ADMIN = "e2e.admin@example.test";
const REVIEWER = "e2e.reviewer@example.test";
const TECH = "e2e.tech1@example.test";
const RUN = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "");
const OUT = path.join(SHOTS, "voice-notes", RUN);
const COMPUTER = { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 900 } };
const HEARD = "Crew is wetting the floor tile before scraping";

// A pretend speech recognizer: a partial phrase, then the finished one, then it stops.
const fakeMicrophone = (heard) => {
  class FakeRecognition {
    start() {
      const words = heard.split(" ");
      setTimeout(() => this.onresult?.({ resultIndex: 0, results: [{ isFinal: false, 0: { transcript: words.slice(0, 3).join(" ") } }] }), 200);
      setTimeout(() => this.onresult?.({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: heard } }] }), 2500);
      setTimeout(() => this.onend?.(), 2700);
    }
    stop() {}
    abort() {}
  }
  window.SpeechRecognition = FakeRecognition;
};

let firmId;
let jobUrl;
const shotOf = async (page, name) => {
  mkdirSync(OUT, { recursive: true });
  await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true });
};

test.describe.configure({ mode: "serial" });

test.beforeAll(async ({ browser }) => {
  firmId = await prepareRun(browser, TECH);
  const p = await signedInPage(browser, ADMIN, COMPUTER);
  jobUrl = await createTestJob(p, firmId, `${RUN} ${TEST_JOB_STREET} (spoken), Testville, MD 20000`);
});

test("phone: a spoken note saves marked spoken, a typed one doesn't", async ({ browser }) => {
  const p = await signedInPage(browser, TECH);
  await p.addInitScript(fakeMicrophone, HEARD);
  await p.goto(`${jobUrl}/visit`);
  await p.getByRole("button", { name: "Check in", exact: true }).click();
  const box = p.getByLabel("What happened");
  await expect(box).toBeVisible({ timeout: 30000 });

  await p.getByRole("button", { name: "Speak", exact: true }).click();
  await expect(p.getByRole("button", { name: "Listening… tap to stop" })).toBeVisible();
  await shotOf(p, "01 listening");
  // Saving is refused while the microphone is on.
  await p.getByRole("button", { name: "Add to log", exact: true }).click();
  await expect(p.getByText(/Listening… tap to stop" first/)).toBeVisible();
  await expect(p.getByRole("button", { name: "Speak", exact: true })).toBeVisible({ timeout: 10000 });
  await expect(box).toHaveValue(HEARD);
  await shotOf(p, "02 words in the box");
  await p.getByRole("button", { name: "Add to log", exact: true }).click();
  await expect(p.getByText(/Log entry saved at/)).toBeVisible();

  const typed = "Typed note: waste bagged.";
  await box.fill(typed);
  await p.getByRole("button", { name: "Add to log", exact: true }).click();
  await expect(p.getByText(/Log entry saved at/)).toBeVisible();

  const jobId = jobUrl.split("/jobs/")[1];
  const v = await admin.from("visits").select("id").eq("job_id", jobId).single();
  const row = async (body) => (await admin.from("visit_log").select("spoken").eq("visit_id", v.data.id).eq("body", body).single()).data;
  expect((await row(HEARD)).spoken).toBe(true);
  expect((await row(typed)).spoken).toBe(false);

  await p.reload();
  await expect(p.getByText("Spoken", { exact: true })).toHaveCount(1);
  await shotOf(p, "03 tech's log with Spoken");
  await p.context().close();

  const r = await signedInPage(browser, REVIEWER, COMPUTER);
  await r.goto(`${jobUrl}/visits/${v.data.id}`);
  await expect(r.getByText("Spoken (checked by the tech before saving)")).toHaveCount(1);
  await shotOf(r, "04 reviewer sees Spoken");
  await r.context().close();
});

test.afterAll(async ({ browser }) => {
  await prepareRun(browser, TECH); // checks the tech out and cancels this run's job
  if (jobUrl) await cancelTestJob(browser, jobUrl);
});
