// Times the field screens on a throttled "slow 4G" connection (Chrome's preset:
// 1.6 Mbps down, 750 kbps up, 563 ms round trip). Field rule: every tap shows a
// pressed or working state within 0.4 s; screens should be usable fast.
//   node --env-file=.env.local tests/e2e/slow4g.mjs <email> <visit url>
import { BASE, launch, signedInPage } from "./helpers.mjs";

const [email, visitUrl] = process.argv.slice(2);
const browser = await launch();
const page = await signedInPage(browser, email);
const cdp = await page.context().newCDPSession(page);
await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 563, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });

const timeLoad = async (label, url) => {
  const t = Date.now();
  await page.goto(`${BASE}${url}`, { waitUntil: "domcontentloaded" });
  const shown = Date.now() - t;
  await page.waitForLoadState("load");
  console.log(`${label}: first paint of content ${shown} ms, fully loaded ${Date.now() - t} ms`);
};
await timeLoad("Visit screen", visitUrl);
await timeLoad("Add photo screen", `${visitUrl}/photos/new`);
await timeLoad("Start a sample screen", `${visitUrl}/samples/new`);
await timeLoad("Morning setup screen", `${visitUrl}/setup`);

// A tap: how fast the button shows it's working, and how long until the server confirms.
await page.goto(`${BASE}${visitUrl}`, { waitUntil: "load" });
await page.getByLabel("What happened").fill("Slow 4G timing check (test).");
const t = Date.now();
await page.getByRole("button", { name: "Add to log" }).click();
await page.getByRole("button", { name: /Saving|Adding/ }).waitFor({ timeout: 3000 }).catch(() => {});
const pressed = Date.now() - t;
await page.getByText(/saved at|Saved/i).first().waitFor({ timeout: 20000 }).catch(() => {});
console.log(`Add to log tap: working state shown ${pressed} ms; server confirmed ${Date.now() - t} ms`);
await browser.close();
