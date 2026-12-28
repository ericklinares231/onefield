// Every page and every button (owner, 2026-12-27: "press every button and make sure they
// all work"). For each test person (admin and reviewer on a computer, admin and tech on a
// phone) it follows every link it can reach in the Test firm and fails on any page that
// errors or is missing, any broken download, any error in the browser, and any failed
// request to the server. Then it presses every button on the firm's own pages and on a
// new test job made for this run, checking the same after each press.
//
// Never pressed here (each has its own test that undoes itself, or would spend money or
// send mail): sign, send, delete, remove / add back, cancel or restore a job, check in or
// out, start or stop a pump, authorize work, AI drafting, sign out, saving a name or a
// password, worker-data deletion schedules. Other jobs (e.g. 400 Mirror Lane) are only
// opened, never pressed. Browser "Are you sure?" boxes are answered No.
// A list of what was opened and pressed is saved in OneField-reports/screenshots/every-button.
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { devices, expect, test } from "@playwright/test";
import { admin, SHOTS, signedInPage } from "./helpers.mjs";
import { cancelTestJob, createTestJob, prepareRun, TEST_JOB_STREET } from "./test-jobs.mjs";

const COMPUTER = { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } };
const PEOPLE = [
  { name: "admin on a computer", email: "e2e.admin@example.test", context: COMPUTER },
  { name: "reviewer on a computer", email: "e2e.reviewer@example.test", context: COMPUTER },
  { name: "admin on a phone", email: "e2e.admin@example.test", context: undefined },
  { name: "tech on a phone", email: "e2e.tech1@example.test", context: undefined, tech: true },
];

/** Buttons never pressed here (see the top of this file). */
const SKIP = /sign out|^sign\b|sign the|sign as|send|delete|remove|add back|cancel job|restore|check in|check out|start pump|stop pump|authorize|work stopped|draft|ask onefield|keep this|use this change|save password|save my name|save the name|deletion|delete/i;
/** Pages whose buttons are never pressed (names, passwords, the owner console, worker data). */
const NO_PRESS_PAGES = /^\/(your-name|set-password|owner)|\/worker-data/;
/** Server error pages, whatever their wording. */
const ERROR_TEXT = /This page couldn.t load|Application error|Internal Server Error|A server error occurred|Unhandled Runtime Error/;

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;
const shape = (url) => url.replace(UUID, ":id").replace(/\?.*$/, "");
/** Downloads and files: fetched and checked, not opened as pages. */
const isFile = (u) => /\/file(\?|$)|\/daily-log(\?|$)|[?&]format=|\/data-sheet/.test(u);

test.describe.configure({ mode: "serial" });

let firmId;
let ownJob; // path of the run's own test job (pressed)
const log = [];

test.beforeAll(async ({ browser }) => {
  test.setTimeout(240_000);
  firmId = await prepareRun(browser, "e2e.tech1@example.test");
  const p = await signedInPage(browser, "e2e.admin@example.test", COMPUTER);
  const url = await createTestJob(p, firmId, `${new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "")} ${TEST_JOB_STREET} (buttons), Testville, MD 20000`);
  ownJob = new URL(url).pathname;
  await p.context().close();
});

test.afterAll(async ({ browser }) => {
  const outDir = path.join(SHOTS, "every-button");
  mkdirSync(outDir, { recursive: true });
  writeFileSync(path.join(outDir, `${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}.txt`), log.join("\n"));
  // Nothing here checks in, so the job has no visit: delete it like the office would.
  if (!ownJob) return;
  const { count } = await admin.from("visits").select("id", { count: "exact", head: true }).eq("job_id", ownJob.split("/jobs/")[1]);
  if (count) {
    await cancelTestJob(browser, ownJob);
    return;
  }
  const p = await signedInPage(browser, "e2e.admin@example.test", COMPUTER);
  await p.goto(ownJob);
  await p.locator("#confirmDelete").fill("delete");
  await p.getByRole("button", { name: "Delete job", exact: true }).click();
  await p.waitForURL(/\/jobs(\?|$)/);
  await p.context().close();
});

/** Collects everything that goes wrong on a page: browser errors and failed server requests. */
function watch(page) {
  const problems = [];
  page.on("pageerror", (e) => problems.push(`browser error: ${e.message.split("\n")[0]}`));
  page.on("console", (m) => {
    if (m.type() === "error" && !/Failed to load resource: net::ERR_INTERNET_DISCONNECTED|favicon/.test(m.text())) problems.push(`console error: ${m.text().slice(0, 200)}`);
  });
  page.on("response", (r) => {
    const u = new URL(r.url());
    if (u.origin === new URL(page.url() || "http://x").origin && r.status() >= 500) problems.push(`server ${r.status()}: ${u.pathname}`);
  });
  page.on("dialog", (d) => void d.dismiss()); // "Are you sure?": No
  return problems;
}

async function checkPage(page, problems, where) {
  const body = await page.locator("body").innerText().catch(() => "");
  if (ERROR_TEXT.test(body)) problems.push(`error page at ${where}`);
  if (/404|This page could not be found/.test(await page.title()) || /^404\b/m.test(body)) problems.push(`page not found: ${where}`);
}

for (const who of PEOPLE) {
  test(`every page and button: ${who.name}`, async ({ browser }) => {
    test.setTimeout(900_000);
    const page = await signedInPage(browser, who.email, who.context);
    const problems = watch(page);
    const origin = new URL(page.url()).origin;
    const seen = new Set();
    const perShape = new Map();
    // A tech has no Dashboard (office only): they start from their home screen and jobs.
    const queue = who.tech ? ["/", `/firms/${firmId}/jobs`, ownJob] : ["/", `/firms/${firmId}`, `/firms/${firmId}/jobs`, ownJob];
    const files = new Set();

    // 1. Every page reachable by a link (at most 2 of each kind, e.g. 2 visit pages).
    while (queue.length) {
      const url = queue.shift();
      if (seen.has(url)) continue;
      const kind = shape(url);
      if ((perShape.get(kind) ?? 0) >= 2 && !url.startsWith(ownJob)) continue;
      seen.add(url);
      perShape.set(kind, (perShape.get(kind) ?? 0) + 1);
      const res = await page.goto(url, { waitUntil: "domcontentloaded" });
      await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {});
      if (!res || res.status() >= 400) problems.push(`${res?.status() ?? "no answer"} opening ${url}`);
      await checkPage(page, problems, url);
      log.push(`${who.name} | opened ${url}`);
      const hrefs = await page.locator("a[href]").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
      for (const h of hrefs) {
        if (!h || h.startsWith("mailto:") || h.startsWith("tel:") || h.startsWith("#")) continue;
        const u = new URL(h, page.url());
        if (u.origin !== origin) continue;
        if (u.pathname.startsWith("/auth/")) continue;
        const next = u.pathname + u.search;
        if (isFile(next)) files.add(next);
        else if (u.pathname === "/" || u.pathname.startsWith(`/firms/${firmId}`) || /^\/(your-name|set-password|owner)/.test(u.pathname)) queue.push(next);
      }
    }

    // 2. Every download link answers.
    for (const f of files) {
      const r = await page.request.get(f);
      if (r.status() !== 200) problems.push(`${r.status()} downloading ${f}`);
      log.push(`${who.name} | downloaded ${f} -> ${r.status()}`);
    }

    // 3. Every button on the firm's own pages and the run's job (and its parts).
    const pressable = [...seen].filter((u) => !NO_PRESS_PAGES.test(u) && (u.startsWith(ownJob) || !/\/jobs\/[0-9a-f-]{36}/.test(u)));
    for (const url of pressable) {
      await page.goto(url);
      await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {});
      const names = await page.locator("button:visible").evaluateAll((bs) => bs.map((b) => (b.getAttribute("aria-label") || b.innerText || "").trim()));
      const seenName = new Map();
      for (const name of names) {
        // The k-th button with this name: found again by name after every reload.
        const k = seenName.get(name) ?? 0;
        seenName.set(name, k + 1);
        if (!name || SKIP.test(name)) {
          log.push(`${who.name} | skipped "${name}" on ${url}`);
          continue;
        }
        const button = page.getByRole("button", { name, exact: true }).nth(k);
        if (!(await button.isVisible().catch(() => false)) || !(await button.isEnabled().catch(() => false))) {
          log.push(`${who.name} | not there any more: "${name}" on ${url}`);
          continue;
        }
        const before = problems.length;
        await button.click({ timeout: 5000 }).catch((e) => problems.push(`couldn't press "${name}" on ${url}: ${e.message.split("\n")[0]}`));
        await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {});
        await page.waitForTimeout(400);
        await checkPage(page, problems, `${url} after pressing "${name}"`);
        log.push(`${who.name} | pressed "${name}" on ${url}${problems.length > before ? "  <-- PROBLEM" : ""}`);
        // Back to the page as it was (sidebar shown again), for the next button.
        await page.evaluate(() => localStorage.removeItem("onefield:sidebar-collapsed")).catch(() => {});
        await page.goto(url);
        await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {});
      }
    }

    await page.context().close();
    log.push(`${who.name} | ${seen.size} pages, ${files.size} downloads`);
    expect(problems, problems.join("\n")).toEqual([]);
  });
}
