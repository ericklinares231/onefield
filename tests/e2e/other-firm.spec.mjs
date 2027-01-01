// Another firm's people can't reach this firm's records through the app (owner,
// 2027-01-01, from the security review). tests/db/every_table_isolation.sql proves it in
// the database; this proves it on the real pages, downloads and buttons:
// 1. Every page and download of a Test firm job, opened by Test firm two's admin and
//    tech by typing its address, with the Test firm's id or with their own: not found.
// 2. The requests the office's and the tech's own buttons send are recorded while a test
//    job is made and worked, then sent again signed in as Test firm two: nothing changes.
// Each has a control: the same address opens, and the same request works, for the Test firm.
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { devices, expect, test } from "@playwright/test";
import { admin, BASE, signedInPage } from "./helpers.mjs";
import { secondFirm } from "./second-firm.mjs";
import { cancelTestJob, createTestJob, prepareRun, TEST_JOB_STREET } from "./test-jobs.mjs";

const ADMIN = "e2e.admin@example.test";
const TECH = "e2e.tech1@example.test";
const RUN = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "");
const DOC_NAME = "other-firm-test.pdf";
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
  await cleanUp(browser); // left by a run that stopped half-way
});
test.afterAll(({ browser }) => cleanUp(browser));

/** This test's own jobs and document: a job with a visit is checked out and cancelled, one without is deleted. */
async function cleanUp(browser) {
  await prepareRun(browser, TECH);
  const jobs = must(await admin.from("jobs").select("id").eq("firm_id", firmId).like("address", `%${TEST_JOB_STREET} (other firm)%`).neq("status", "cancelled"), "this test's jobs");
  for (const j of jobs) {
    if (must(await admin.from("visits").select("id").eq("job_id", j.id), "its visits").length) await cancelTestJob(browser, `/firms/${firmId}/jobs/${j.id}`);
    else must(await admin.from("jobs").delete().eq("id", j.id), "delete the job");
  }
  const docs = must(await admin.from("job_documents").select("id, storage_path").eq("firm_id", firmId).eq("file_name", DOC_NAME), "this test's documents");
  for (const d of docs) {
    must(await admin.storage.from("job-documents").remove([d.storage_path]), "delete the file");
    must(await admin.from("job_documents").delete().eq("id", d.id), "delete the document");
  }
}

/** An uploaded report of the Test firm, not used for a job yet (so its review page opens). */
async function makeDocument() {
  const path = `${firmId}/${randomUUID()}.pdf`;
  must(await admin.storage.from("job-documents").upload(path, readFileSync("tests/fixtures/sample-text-report.pdf"), { contentType: "application/pdf" }), "upload the document");
  const by = must(await admin.from("profiles").select("id").eq("email", ADMIN).single(), "the admin").id;
  const row = { firm_id: firmId, kind: "inspection_report", file_name: DOC_NAME, storage_path: path, page_count: 1, pages: [{ page: 1, text: "Test page", method: "text" }], uploaded_by: by };
  return must(await admin.from("job_documents").insert(row).select("id").single(), "the document").id;
}

test("pages and downloads: not found for another firm's people", async ({ browser }) => {
  // A signed daily log, a signed final report and a document, whichever jobs they're on.
  const log = must(await admin.from("report_signoffs").select("id, visit_id, job_id").eq("firm_id", firmId).order("signed_at", { ascending: false }).limit(1).single(), "a signed daily log");
  const final = must(await admin.from("final_report_signoffs").select("id, job_id").eq("firm_id", firmId).order("signed_at", { ascending: false }).limit(1).single(), "a signed final report");
  const job = `jobs/${log.job_id}`;
  const visit = `${job}/visits/${log.visit_id}`;
  const firmPages = ["", "/worker-data", "/saves", "/team", "/jobs", "/report-wording", "/minimums", "/jobs/new", "/jobs/new/quick", "/jobs/new/document"];
  const doc = await makeDocument();
  const jobPages = [job, `${job}/visit`, `${job}/visit/setup`, `${job}/visit/samples/new`, `${job}/visit/photos/new`, `${job}/report`, visit, `${visit}/details`,
    `documents/${doc}`, `documents/${doc}?page=1`, `jobs/new/document/${doc}`,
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
 * Everything about a job that the recorded buttons change, whichever firm a row says it's for,
 * to compare before and after. Only the save log is the Test firm's alone: a refused save is
 * logged as failed in the other firm's own log, by design.
 */
async function jobRecords(jobId) {
  const out = {};
  out.jobs = must(await admin.from("jobs").select("*").eq("id", jobId), "jobs");
  for (const t of ["job_materials", "job_assignments", "visits", "visit_log", "air_samples"]) {
    out[t] = must(await admin.from(t).select("*").eq("job_id", jobId), t).map((r) => JSON.stringify(r)).sort();
  }
  out.save_attempts = must(await admin.from("save_attempts").select("*").eq("job_id", jobId).eq("firm_id", firmId), "save_attempts").map((r) => JSON.stringify(r)).sort();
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
  record(tech, sent);
  await tech.goto(`${jobUrl}/visit`);
  await tech.getByRole("button", { name: "Check in", exact: true }).click();
  await expect(tech.getByRole("heading", { name: /Air samples/ })).toBeVisible({ timeout: 30000 });
  await tech.getByLabel("What happened").fill("Other firm test note.");
  await tech.getByRole("button", { name: "Add to log", exact: true }).click();
  await expect.poll(async () => (await jobRecords(jobId)).visit_log.filter((l) => l.includes("Other firm test note.")).length, { timeout: 30000 }).toBe(1);

  // Sending the very same answers again could succeed and look like nothing happened. So put the
  // job back as it was before those buttons, and give the check-in and the note new ids: now any
  // request that gets through leaves a mark.
  const visitId = JSON.parse((await jobRecords(jobId)).visits[0]).id;
  const noteId = JSON.parse((await jobRecords(jobId)).visit_log.find((l) => l.includes("Other firm test note."))).id;
  must(await admin.from("job_assignments").delete().eq("job_id", jobId), "take the tech off");
  must(await admin.from("job_materials").update({ confirmed_by: null, confirmed_at: null }).eq("job_id", jobId), "unconfirm the material");
  must(await admin.from("jobs").update({ status: "setup", neshap_notice_date: null, permit_numbers: null }).eq("id", jobId), "put the job back in setup");
  const ofFirm = sent
    .filter((s) => s.body.includes(firmId) || s.url.includes(firmId))
    .map((s) => ({ ...s, body: s.body.replaceAll(noteId, randomUUID()) }))
    .map((s) => (s.body.includes('"check-in"') ? { ...s, body: s.body.replaceAll(visitId, randomUUID()) } : s));
  // Make job, add material, notices, assign, confirm, active; check in, note.
  expect(ofFirm.length, "recorded requests").toBeGreaterThanOrEqual(8);

  const before = { records: await jobRecords(jobId), one: await jobCount(firmId), two: await jobCount(two.firmId) };
  const swap = (s) => ({ ...s, url: s.url.replaceAll(firmId, two.firmId), body: s.body.replaceAll(firmId, two.firmId) });
  // As sent; and, for the ones about this job, with their own firm's id put in.
  const tries = [...ofFirm, ...ofFirm.filter((s) => s.url.includes(jobId) || s.body.includes(jobId)).map(swap)];
  for (const email of two.people) {
    const p = await signedInPage(browser, email, COMPUTER);
    for (const s of tries) {
      const r = await replay(p, s);
      // With the Test firm's id the app itself says "not found", before the database is asked.
      if (s.body.includes(firmId)) expect.soft(r.status(), `${email} sending ${s.body.slice(0, 120)}`).toBe(404);
    }
    await p.context().close();
  }
  expect(await jobRecords(jobId)).toEqual(before.records);
  expect(await jobCount(firmId), "jobs in the Test firm").toBe(before.one);
  expect(await jobCount(two.firmId), "jobs in Test firm two").toBe(before.two);

  // Control: the office's same requests, sent the same way by the Test firm's own admin, all work.
  for (const s of ofFirm.filter((x) => x.url.includes(jobId) && !x.url.endsWith("/visit"))) await replay(office, s);
  const after = await jobRecords(jobId);
  expect(after.job_materials.length, "control: material added").toBe(before.records.job_materials.length + 1);
  expect(after.job_materials.some((m) => JSON.parse(m).confirmed_at), "control: material confirmed").toBe(true);
  expect(after.job_assignments.length, "control: tech assigned").toBe(1);
  expect(after.jobs[0]).toMatchObject({ status: "active", neshap_notice_date: "2026-12-20", permit_numbers: "AUTO-TEST-001 (test)" });
  await office.context().close();
  await tech.context().close();
});
