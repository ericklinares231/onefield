// Sign-in links and signed-out pages (docs/launch/sign-in-rules.md). Test people only.
import { expect, test } from "@playwright/test";
import { admin } from "./helpers.mjs";

const TECH = "e2e.tech1@example.test";

test("every page carries the security headers (no framing, no sniffing, no location, referrers kept in)", async ({ request }) => {
  // The login page stands in for every app page: the headers are set app-wide (next.config.ts).
  const res = await request.get("/login");
  const h = res.headers();
  expect(h["x-frame-options"]).toBe("DENY");
  expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(h["permissions-policy"]).toContain("geolocation=()");
});

test("a sign-in link works once; opened again it says so and offers a new one", async ({ page, browser }) => {
  const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email: TECH });
  if (error) throw error;
  const link = `/auth/confirm?token_hash=${data.properties.hashed_token}&type=email`;
  await page.goto(link);
  await page.waitForURL((u) => u.pathname === "/" || u.pathname === "/set-password");
  // The same link on another device (no session there).
  const other = await browser.newContext();
  const p2 = await other.newPage();
  await p2.goto(link);
  await expect(p2).toHaveURL(/\/login\?error=link/);
  await expect(p2.getByText("That sign-in link has expired or was already used. Request a new one.")).toBeVisible();
  await other.close();
});

test("signed out, a firm page sends you to the login page and shows no firm data", async ({ page }) => {
  const { data } = await admin.from("firms").select("id").eq("name", "Test firm").single();
  await page.goto(`/firms/${data.id}`);
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByText(/Needs attention/i)).toHaveCount(0);
});

test("a wrong password gets one plain message (no hint whether the email exists)", async ({ page }) => {
  await page.goto("/login");
  await page.locator("#pw-email").fill(TECH);
  await page.locator("#pw").fill("not-the-password-123");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  // After several runs Supabase's sign-in limit may answer instead: also one plain message.
  await expect(page.getByText(/Email or password is wrong\.|Too many tries\./)).toBeVisible();
});

test("Sign out ends the session: the app asks to sign in again", async ({ browser }) => {
  const { signedInPage } = await import("./helpers.mjs");
  const p = await signedInPage(browser, TECH);
  await p.goto("/");
  await p.getByRole("button", { name: "Sign out" }).first().click();
  await expect(p).toHaveURL(/\/login/);
  await p.goto("/");
  await expect(p).toHaveURL(/\/login/);
  await p.context().close();
});
