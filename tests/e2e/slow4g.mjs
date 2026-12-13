// Times the field screens on a throttled "slow 4G" connection (Chrome DevTools'
// preset: 1.6 Mbps down and 750 kbps up, each x 0.9, 562.5 ms round trip).
// Anything missed (no working state, no confirmation) fails loudly. Field rule: every tap shows a
// pressed or working state within 0.4 s; screens should be usable fast.
//   node --env-file=.env.local tests/e2e/slow4g.mjs <email> <visit url>
import { BASE, launch, signedInPage } from "./helpers.mjs";

const [email, visitUrl] = process.argv.slice(2);
const browser = await launch();
const page = await signedInPage(browser, email);
const cdp = await page.context().newCDPSession(page);
await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 562.5, downloadThroughput: ((1.6 * 1000 * 1000) / 8) * 0.9, uploadThroughput: ((750 * 1000) / 8) * 0.9 });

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
const note = `Slow 4G timing check (test) ${new Date().toISOString()}`;
await page.getByLabel("What happened").fill(note);
const t = Date.now();
const working = page.getByRole("button", { name: /Saving|Adding/ }).waitFor({ timeout: 3000 });
await page.getByRole("button", { name: "Add to log" }).click();
await working; // throws if the working state never shows
const pressed = Date.now() - t;
// Confirmed = this note appears in today's log; a "Not saved" message is a failure.
const outcome = await Promise.race([
  page.getByText(note, { exact: true }).waitFor({ timeout: 20000 }).then(() => "saved"),
  page.getByText(/Not saved/).first().waitFor({ timeout: 20000 }).then(() => "not saved"),
]);
if (outcome !== "saved") throw new Error("The note was not saved on slow 4G");
console.log(`Add to log tap: working state shown ${pressed} ms; server confirmed ${Date.now() - t} ms`);
await browser.close();
