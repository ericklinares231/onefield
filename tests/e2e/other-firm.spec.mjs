// Another firm's people can't reach this firm's records through the app (owner,
// 2027-01-01, from the security review). tests/db/every_table_isolation.sql proves it in
// the database; this proves it on the real pages, downloads and buttons:
// 1. Every page and download of a Test firm job, opened by Test firm two's admin and
//    tech by typing its address, with the Test firm's id or with their own: not found.
// 2. The requests the office's and the tech's own buttons send are recorded while a test
//    job is made and worked, then sent again signed in as Test firm two: nothing changes.
// Each has a control: the same address opens, and the same request works, for the Test firm.
import { devices, expect, test } from "@playwright/test";
import { admin, BASE, signedInPage } from "./helpers.mjs";
import { secondFirm } from "./second-firm.mjs";
import { cancelTestJob, createTestJob, prepareRun, TEST_JOB_STREET } from "./test-jobs.mjs";

const ADMIN = "e2e.admin@example.test";
const TECH = "e2e.tech1@example.test";
const RUN = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "");
const COMPUTER = { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 900 } };

const must = (r, what) => {
  if (r.error) throw new Error(`${what}: ${r.error.message}`);
  return r.data;
};

let firmId;
let two; // { firmId, people }

test.beforeAll(async ({ browser }) => {
  firmId = await prepareRun(browser, TECH);
  two = await secondFirm();
});

test("pages and downloads: not found for another firm's people", async ({ browser }) => {
  // A signed daily log, a signed final report and a document, whichever jobs they're on.
  const log = must(await admin.from("report_signoffs").select("id, visit_id, job_id").eq("firm_id", firmId).order("signed_at", { ascending: false }).limit(1).single(), "a signed daily log");
  const final = must(await admin.from("final_report_signoffs").select("id, job_id").eq("firm_id", firmId).order("signed_at", { ascending: false }).limit(1).single(), "a signed final report");
  const job = `jobs/${log.job_id}`;
  const visit = `${job}/visits/${log.visit_id}`;
  const firmPages = ["", "/worker-data", "/saves", "/team", "/jobs", "/report-wording", "/minimums", "/jobs/new", "/jobs/new/quick", "/jobs/new/document"];
  const jobPages = [job, `${job}/visit`, `${job}/report`, visit, `${visit}/details`,
    `${visit}/daily-log`, `${visit}/daily-log?format=pdf`, `${visit}/daily-log?signoff=${log.id}`,
    `jobs/${final.job_id}/report/file?signoff=${final.id}`, `jobs/${final.job_id}/report/file?signoff=${final.id}&format=pdf`].map((u) => `/${u}`);

  const open = async (page, url) => {
    const r = await page.context().request.get(`${BASE}${url}`, { maxRedirects: 0 });
    return { status: r.status(), body: await r.text() };
  };
  // Control: the Test firm's admin opens them all. (A visit page may send on to another: also fine.)
  const own = await signedInPage(browser, ADMIN, COMPUTER);
  for (const u of [...firmPages, ...jobPages]) {
    expect.soft((await open(own, `/firms/${firmId}${u}`)).status, `control: the Test firm's admin opens ${u || "/"}`).toBeLessThan(400);
  }
  await own.context().close();

  const address = must(await admin.from("jobs").select("address").eq("id", log.job_id).single(), "the job").address;
  for (const email of two.people) {
    const p = await signedInPage(browser, email, COMPUTER);
    expect((await open(p, `/firms/${two.firmId}/jobs`)).status, `control: ${email} opens their own firm`).toBe(200);
    const urls = [...[...firmPages, ...jobPages].map((u) => `/firms/${firmId}${u}`), ...jobPages.map((u) => `/firms/${two.firmId}${u}`)];
    for (const u of urls) {
      const r = await open(p, u);
      expect.soft(r.status, `${email} opening ${u}`).toBe(404);
      expect.soft(r.body.includes(address), `${email} sees the job's address at ${u}`).toBe(false);
    }
    await p.context().close();
  }
});

/**
 * The Test firm's records about a job that the recorded buttons change, to compare before and
 * after. (A refused save is logged as failed in the other firm's own save log: that's by design.)
 */
async function jobRecords(jobId) {
  const out = {};
  out.jobs = must(await admin.from("jobs").select("*").eq("id", jobId), "jobs");
  for (const t of ["job_materials", "job_assignments", "visits", "visit_log", "air_samples", "save_attempts"]) {
    out[t] = must(await admin.from(t).select("*").eq("job_id", jobId).eq("firm_id", firmId), t).map((r) => JSON.stringify(r)).sort();
  }
  return out;
}
const jobCount = async (firm) => {
  const r = await admin.from("jobs").select("id", { count: "exact", head: true }).eq("firm_id", firm);
  must(r, "count jobs");
  return r.count;
};

/** Records every button's request (Next.js "server action") this page sends. */
function record(page, sent) {
  page.on("request", (r) => {
    const id = r.headers()["next-action"];
    if (r.method() === "POST" && id) sent.push({ url: r.url(), headers: r.headers(), body: r.postDataBuffer()?.toString("latin1") ?? "" });
  });
}
const replay = (page, s) =>
  page.context().request.fetch(s.url, {
    method: "POST",
    maxRedirects: 0,
    headers: { "next-action": s.headers["next-action"], "content-type": s.headers["content-type"], accept: "text/x-component", origin: BASE },
    data: Buffer.from(s.body, "latin1"),
  });

test("buttons: the same requests sent by another firm's people change nothing", async ({ browser }) => {
  const sent = [];
  const office = await signedInPage(browser, ADMIN, COMPUTER);
  record(office, sent);
  const jobUrl = await createTestJob(office, firmId, `${RUN} ${TEST_JOB_STREET} (other firm), Testville, MD 20000`);
  const jobId = new URL(jobUrl, BASE).pathname.split("/").pop();

  const tech = await signedInPage(browser, TECH);
  try {
    record(tech, sent);
    await tech.goto(`${jobUrl}/visit`);
    await tech.getByRole("button", { name: "Check in", exact: true }).click();
    await expect(tech.getByRole("heading", { name: /Air samples/ })).toBeVisible({ timeout: 30000 });
    await tech.getByLabel("What happened").fill("Other firm test note.");
    await tech.getByRole("button", { name: "Add to log", exact: true }).click();
    await expect.poll(async () => (await jobRecords(jobId)).visit_log.filter((l) => l.includes("Other firm test note.")).length, { timeout: 30000 }).toBe(1);

    const ofFirm = sent.filter((s) => s.body.includes(firmId) || s.url.includes(firmId));
    // Make job, add material, notices, assign, confirm, active; check in, note.
    expect(ofFirm.length, "recorded requests").toBeGreaterThanOrEqual(8);

    const before = { records: await jobRecords(jobId), one: await jobCount(firmId), two: await jobCount(two.firmId) };
    const swap = (s) => ({ ...s, url: s.url.replaceAll(firmId, two.firmId), body: s.body.replaceAll(firmId, two.firmId) });
    // As sent; and, for the ones about this job, with their own firm's id put in.
    const tries = [...ofFirm, ...ofFirm.filter((s) => s.url.includes(jobId) || s.body.includes(jobId)).map(swap)];
    const answers = [];
    for (const email of two.people) {
      const p = await signedInPage(browser, email, COMPUTER);
      for (const s of tries) {
        const r = await replay(p, s);
        answers.push(`${s.url.includes(firmId) || s.body.includes(firmId) ? "their id" : "own id"} ${r.status()}`);
        // With the Test firm's id the app itself says "not found", before the database is asked.
        if (s.body.includes(firmId)) expect.soft(r.status(), `${email} sending ${s.body.slice(0, 120)}`).toBe(404);
      }
      await p.context().close();
    }
    console.log(`${answers.length} requests sent again: ${[...new Set(answers)].map((a) => `${a} x${answers.filter((b) => b === a).length}`).join(", ")}`);
    expect(await jobRecords(jobId)).toEqual(before.records);
    expect(await jobCount(firmId), "jobs in the Test firm").toBe(before.one);
    expect(await jobCount(two.firmId), "jobs in Test firm two").toBe(before.two);

    // Control: a request sent again this way does work for the Test firm's own admin.
    const add = ofFirm.find((s) => s.body.includes("Floor tile and mastic, 9x9"));
    await replay(office, add);
    expect((await jobRecords(jobId)).job_materials.length, "control: the Test firm's admin adds the material again").toBe(before.records.job_materials.length + 1);
  } finally {
    await office.context().close();
    await tech.context().close();
    await prepareRun(browser, TECH); // checks out and cancels this run's job
  }
  const after = must(await admin.from("jobs").select("status").eq("id", jobId).single(), "the run's job");
  if (after.status !== "cancelled") await cancelTestJob(browser, jobUrl);
});
