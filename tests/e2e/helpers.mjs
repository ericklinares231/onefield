// Browser-test helpers: sign a made-up test person in (a one-time link made
// on this Mac with the secret key; no email is sent), open an iPhone-sized
// page, and save numbered screenshots. Test people only (@example.test).
import { mkdirSync } from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { chromium, devices } from "@playwright/test";

export const BASE = process.env.E2E_BASE ?? "http://localhost:3000";
export const SHOTS = process.env.E2E_SHOTS ?? path.join(process.env.HOME, "Documents/OneField-reports/screenshots");

export const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });

/** A browser page signed in as this test person: iPhone size, or `contextOptions` (e.g. a computer-size viewport). */
export async function signedInPage(browser, email, contextOptions) {
  if (!email.endsWith("@example.test")) throw new Error("Browser tests sign in test people only");
  const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email });
  if (error) throw new Error(`sign-in link for ${email}: ${error.message}`);
  const iphone = devices["iPhone 14"];
  const context = await browser.newContext(contextOptions ?? { ...iphone, defaultBrowserType: undefined });
  const page = await context.newPage();
  await page.goto(`${BASE}/auth/confirm?token_hash=${data.properties.hashed_token}&type=email`);
  // Test people have no password, so a link sign-in offers to create one: "Not now".
  await page.waitForURL((u) => u.pathname === "/" || u.pathname === "/set-password");
  if (new URL(page.url()).pathname === "/set-password") await page.goto(`${BASE}/`);
  return page;
}

export async function launch() {
  // The Mac's own Google Chrome (no browser download needed).
  return chromium.launch({ channel: "chrome" });
}

let n = 0;
/** Saves "NN name.png" (what the phone screen shows) into the run's folder. */
export async function shot(page, folder, name) {
  mkdirSync(folder, { recursive: true });
  n += 1;
  const file = path.join(folder, `${String(n).padStart(2, "0")} ${name}.png`);
  await page.screenshot({ path: file, fullPage: false });
  return file;
}

/** The visible buttons, links and fields on the page, to see what can be tapped. */
export async function describe(page) {
  return page.evaluate(() =>
    [...document.querySelectorAll("button, a, input, textarea, label, h1, h2, [role=group]")]
      .filter((el) => el.offsetParent !== null || el.tagName === "INPUT")
      .map((el) => `${el.tagName.toLowerCase()}${el.type ? `[${el.type}]` : ""}: ${(el.innerText || el.getAttribute("aria-label") || el.getAttribute("placeholder") || el.name || "").trim().slice(0, 80)}`),
  );
}
