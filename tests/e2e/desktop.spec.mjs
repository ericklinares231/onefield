// The office layout on a computer (components/office-shell.tsx): the sidebar's pages
// and jobs grouped by date, a job broken down into its parts, search, where-you-are,
// hiding the sidebar; and on a phone none of it shows. Test people and the Test firm only.
import { devices, expect, test } from "@playwright/test";
import { admin, signedInPage } from "./helpers.mjs";

const COMPUTER = { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } };
let firmId;
let job; // a test job with visits

test.beforeAll(async () => {
  firmId = (await admin.from("firms").select("id").eq("name", "Test firm").single()).data.id;
  job = (await admin.from("jobs").select("id, address").eq("firm_id", firmId).like("address", "200 Dry Run Road%").single()).data;
});

test("sidebar: pages, jobs by date, a job's parts, where you are", async ({ browser }) => {
  const p = await signedInPage(browser, "e2e.admin@example.test", COMPUTER);
  await p.goto(`/firms/${firmId}`);
  const side = p.getByRole("navigation", { name: "OneField" });
  await expect(side.getByRole("link", { name: "Dashboard" })).toHaveAttribute("aria-current", "page");
  for (const name of ["Jobs", "Team", "Sampling minimums", "Report wording", "Worker data", "Field saves"]) await expect(side.getByRole("link", { name, exact: true })).toBeVisible();
  // At least one date group is shown, and closed jobs are folded away.
  await expect(side.getByText(/^(Today|Yesterday|This week|This month|Older)$/).first()).toBeVisible();
  const closedJobs = (await admin.from("jobs").select("id", { count: "exact", head: true }).eq("firm_id", firmId).in("status", ["complete", "cancelled"])).count;
  if (closedJobs) await expect(side.getByText(/^Closed \(\d+\)$/)).toBeVisible();
  // Open a job: its visits, final report and materials appear under it.
  await side.getByRole("link", { name: "200 Dry Run Road" }).click();
  await expect(p).toHaveURL(new RegExp(`/jobs/${job.id}$`));
  const visit = side.getByRole("link", { name: /· Test/ }).first();
  await expect(visit).toBeVisible();
  await expect(side.getByRole("link", { name: "Final report" })).toBeVisible();
  await expect(side.getByRole("link", { name: "Materials & setup" })).toBeVisible();
  await visit.click();
  await expect(p).toHaveURL(/\/visits\/[0-9a-f-]{36}$/);
  const where = p.getByRole("navigation", { name: "Where you are" });
  await expect(where.getByRole("link", { name: "Jobs" })).toBeVisible();
  await expect(where.getByRole("link", { name: job.address })).toBeVisible();
  await expect(where.locator('[aria-current="page"]')).toContainText("· Test");
  // The old "← back" link is hidden on a computer.
  await expect(p.locator("main a", { hasText: "←" })).toBeHidden();
  await p.context().close();
});

test("search filters the jobs; the sidebar hides and comes back", async ({ browser }) => {
  const p = await signedInPage(browser, "e2e.reviewer@example.test", COMPUTER);
  await p.goto(`/firms/${firmId}`);
  const side = p.getByRole("navigation", { name: "OneField" });
  // A reviewer sees no admin pages.
  await expect(side.getByRole("link", { name: "Team", exact: true })).toHaveCount(0);
  await p.keyboard.press("ControlOrMeta+k");
  await expect(p.getByRole("searchbox")).toBeFocused();
  await p.keyboard.type("dry run");
  await expect(side.getByRole("link", { name: "200 Dry Run Road" })).toBeVisible();
  await expect(side.getByRole("link", { name: "100 Example Way" })).toHaveCount(0);
  await p.getByRole("searchbox").fill("no such job zzz");
  await expect(side.getByText("No job matches.")).toBeVisible();
  await p.getByRole("button", { name: "Hide the sidebar" }).click();
  await expect(side).toHaveCount(0);
  await p.reload();
  await expect(p.getByRole("navigation", { name: "OneField" })).toHaveCount(0); // remembered on this computer
  await p.getByRole("button", { name: "Show the sidebar" }).click();
  await expect(p.getByRole("navigation", { name: "OneField" })).toBeVisible();
  await p.context().close();
});

test("on a phone: no sidebar or top bar, the page as before", async ({ browser }) => {
  const p = await signedInPage(browser, "e2e.admin@example.test");
  await p.goto(`/firms/${firmId}`);
  await expect(p.getByRole("navigation", { name: "OneField" })).toBeHidden();
  await expect(p.getByRole("searchbox")).toBeHidden();
  await expect(p.getByRole("link", { name: "← Your firms" })).toBeVisible();
  await p.context().close();
});

test("a tech on a computer gets no office sidebar", async ({ browser }) => {
  const p = await signedInPage(browser, "e2e.tech1@example.test", COMPUTER);
  await p.goto(`/firms/${firmId}/jobs`);
  await expect(p.getByRole("navigation", { name: "OneField" })).toHaveCount(0);
  await p.context().close();
});
