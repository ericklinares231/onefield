// Clean-up for the browser tests' own jobs ("... Automated Test Way"): an earlier run
// that stopped half-way is checked out and cancelled, and each run's job is cancelled
// at the end (a job with a visit can't be deleted), so none stays on the Dashboard.
// Done in the app, as the test people. Test firm only.
import { devices, expect } from "@playwright/test";
import { admin, signedInPage } from "./helpers.mjs";

export const TEST_JOB_STREET = "Automated Test Way";
const ADMIN = "e2e.admin@example.test";
const COMPUTER = { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 900 } };

/** The Test firm's id; first checks out and cancels any half-finished run of this tech. */
export async function prepareRun(browser, techEmail) {
  const { data, error } = await admin.from("firms").select("id").eq("name", "Test firm").single();
  if (error) throw new Error(`Test firm: ${error.message}`);
  const firmId = data.id;
  // A tech has one open visit at a time: an earlier failed run's open visit would block check-in.
  const tech = await admin.from("profiles").select("id").eq("email", techEmail).single();
  const open = await admin.from("visits").select("id, job_id, jobs(address)").eq("user_id", tech.data.id).is("checked_out_at", null);
  const stale = (open.data ?? []).filter((v) => !(v.jobs?.address ?? "").includes(TEST_JOB_STREET));
  if (stale.length) throw new Error(`The test tech is checked in elsewhere (${stale.map((v) => v.jobs?.address).join(", ")}): check out first`);
  for (const v of open.data ?? []) {
    const url = `/firms/${firmId}/jobs/${v.job_id}`;
    const p = await signedInPage(browser, techEmail);
    await p.goto(`${url}/visit`);
    await p.getByRole("button", { name: "Check out" }).last().click();
    // The pinned bottom bar can cover the button while it counts as "on screen": bring it
    // to the middle first (as a person scrolls), once the step's own smooth scroll is done.
    await p.waitForTimeout(1000);
    const now = p.getByRole("button", { name: "Check out now" });
    await now.evaluate((el) => el.scrollIntoView({ block: "center" }));
    await now.click();
    await p.waitForURL(/\/details/);
    await p.context().close();
    await cancelTestJob(browser, url);
  }
  return firmId;
}

/**
 * Cancels a run's job and checks it worked (the "Cancelled job" panel); fails loudly otherwise.
 * alsoRestore: first cancel, Restore job (back to Active), then cancel again, to prove Restore works.
 */
export async function cancelTestJob(browser, url, alsoRestore = false) {
  const p = await signedInPage(browser, ADMIN, COMPUTER);
  await p.goto(url);
  await expect(p.locator("h1")).toContainText(TEST_JOB_STREET);
  const cancel = async () => {
    await p.locator("#cancelReason").fill("Automated test run");
    await p.getByRole("button", { name: "Cancel job", exact: true }).click();
    await expect(p.getByRole("heading", { name: "Cancelled job" })).toBeVisible({ timeout: 30000 });
  };
  if (!(await p.getByRole("heading", { name: "Cancelled job" }).count())) await cancel();
  if (alsoRestore) {
    // Restore (back to Active), then cancel again: proves Restore even when an earlier step cancelled it.
    await p.getByRole("button", { name: /^Restore job/ }).click();
    await expect(p.getByText("Job restored to Active.")).toBeVisible({ timeout: 30000 });
    await cancel();
  }
  await p.context().close();
}

/** In the app as the admin (page `p`): a monitoring job with one confirmed material, notices, Test Tech One assigned, active. Returns its URL. */
export async function createTestJob(p, firmId, address) {
  await p.goto(`/firms/${firmId}/jobs/new`);
  await p.selectOption("#jobType", "asbestos_monitoring");
  await p.fill("#clientName", "Automated Test Abatement Co (test)");
  await p.getByLabel("Job address").fill(address);
  await p.getByLabel("State (sets the rules)").fill("MD");
  await p.getByRole("button", { name: "Create job" }).click();
  await p.waitForURL(/\/jobs\/[0-9a-f-]{36}/);
  const jobUrl = p.url().split("?")[0];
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
  return jobUrl;
}
