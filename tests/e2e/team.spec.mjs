// The Team page after removing someone (live bug, 2026-12-27: the page failed because a
// removed member's profile was hidden by the database). Removes Test Tech Two, checks the
// Team page shows them by name, marked Removed (migration 20261228000039: admins see past
// members), and a job page still loads; then adds them back.
import { devices, expect, test } from "@playwright/test";
import { admin, signedInPage } from "./helpers.mjs";

const COMPUTER = { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 900 } };

test("remove a member, the Team and job pages still load, add them back", async ({ browser }) => {
  const firmId = (await admin.from("firms").select("id").eq("name", "Test firm").single()).data.id;
  const job = (await admin.from("jobs").select("id").eq("firm_id", firmId).like("address", "200 Dry Run Road%").single()).data;
  const p = await signedInPage(browser, "e2e.admin@example.test", COMPUTER);
  await p.goto(`/firms/${firmId}/team`);
  const row = p.locator("li", { hasText: "Test Tech Two" });
  await row.getByRole("button", { name: "Remove" }).click();
  try {
    const removed = p.locator("li", { hasText: "Test Tech Two" });
    await expect(removed.getByText("Removed")).toBeVisible({ timeout: 30000 });
    await expect(removed.getByText("e2e.tech2@example.test")).toBeVisible();
    await expect(removed.getByRole("button", { name: "Add back" })).toBeVisible();
    // A job page reads the team too.
    await p.goto(`/firms/${firmId}/jobs/${job.id}`);
    await expect(p.locator("h1")).toContainText("200 Dry Run Road");
    await p.goto(`/firms/${firmId}/team`);
  } finally {
    // Add back whichever way the checks went, so the test firm keeps its tech.
    await p.locator("li", { hasText: "Test Tech Two" }).getByRole("button", { name: "Add back" }).click();
    await expect(p.locator("li", { hasText: "Test Tech Two" }).getByRole("button", { name: "Remove" })).toBeVisible({ timeout: 30000 });
  }
  await p.context().close();
});
