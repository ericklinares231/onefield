// OneField's service worker: offline step B (owner, 2026-12-31). Lets today's visit
// screen, its Start a sample screen and its morning setup (step B2) open with no signal.
//
// What the phone keeps:
// - the app's own files (code, styles, icons; no firm data), so the app can start;
// - a copy of the visit you're checked in to, its Start a sample screen and its
//   morning setup (one copy for every ?area and ?step), only
//   when the page marks itself as that visit (data-onefield-keep, components/
//   keep-on-phone.tsx). Refreshed as the visit screen is used with signal; another
//   job's copy is dropped; ignored after a day; deleted at check-out and sign-out
//   (clearAllDrafts), when the sign-in page opens, and when the visit page loads
//   without the mark (checked out, removed from the firm). The copy holds what the
//   screen shows: no worker names or SSN digits (initials only).
// With signal, every screen comes fresh from the server; a copy is shown only with no
// signal (or a server that doesn't answer in 4 seconds, or answers with an error), with
// a banner saying when it was loaded. Saves (POST) are never touched here: they go
// through the one save function (lib/db/field-save.ts).
const STATIC = "onefield-static-v2";
const VISIT = "onefield-visit";
const MAX_AGE_MS = 24 * 60 * 60 * 1000;
/** A copy this fresh isn't fetched again (the page asks after every change; at most one reload per 2 minutes). */
const FRESH_MS = 2 * 60 * 1000;
/** Weak signal: after this long, the kept copy is shown instead of waiting on the server. */
const SLOW_MS = 4000;
/** Old builds' files are dropped after this long unused (a kept page's files stay). */
const OLD_FILE_MS = 14 * 24 * 60 * 60 * 1000;
const MARK = /data-onefield-keep="([0-9a-f-]{36})"/;

const visitPath = /^\/firms\/[^/]+\/jobs\/[^/]+\/visit$/;
const samplePath = /^\/firms\/[^/]+\/jobs\/[^/]+\/visit\/samples\/new$/;
const setupPath = /^\/firms\/[^/]+\/jobs\/[^/]+\/visit\/setup$/;
const isKeptPath = (p) => visitPath.test(p) || samplePath.test(p) || setupPath.test(p);
const visitOf = (p) => p.replace(/\/(samples\/new|setup)$/, "");
const isBuildFile = (p) => p.startsWith("/_next/static/");
const isIcon = (p) => p.startsWith("/brand/") || p === "/icon.svg" || p === "/apple-icon.png" || p === "/favicon.ico";
const isSignIn = (p) => p === "/login" || p.startsWith("/auth/");

/** Set when the kept copy is deleted, so a reload already under way can't put it back. */
let forgottenAt = 0;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(STATIC).then((c) => c.add("/offline.html")));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) if (name !== STATIC && name !== VISIT) await caches.delete(name);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (isBuildFile(url.pathname)) return event.respondWith(buildFile(req));
  if (isIcon(url.pathname)) return event.respondWith(icon(req));
  if (req.mode === "navigate") event.respondWith(navigate(event, url));
});

self.addEventListener("message", (event) => {
  const d = event.data || {};
  // The visit page, as it's shown or changes (components/keep-on-phone.tsx).
  if (d.type === "keep" && isKeptPath(String(d.path))) event.waitUntil(keepIfStale(String(d.path)));
  // Check-out or sign-out (clearAllDrafts): the copy goes, and stays gone.
  if (d.type === "forget") event.waitUntil(forgetAll());
});

/** Build files have a new name for every change: kept once, used from the phone. */
async function buildFile(req) {
  const cache = await caches.open(STATIC);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) await cache.put(req, stamped(res.clone()));
  return res;
}

/** Logos and icons keep their names when they change: fresh with signal, kept for none. */
async function icon(req) {
  const cache = await caches.open(STATIC);
  try {
    const res = await fetch(req);
    if (res.ok) await cache.put(req, stamped(res.clone()));
    return res;
  } catch {
    return (await cache.match(req)) || Response.error();
  }
}

/** A copy of a response that says when it was kept. */
function stamped(res) {
  const headers = new Headers(res.headers);
  headers.set("x-onefield-at", new Date().toISOString());
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

async function navigate(event, url) {
  if (isSignIn(url.pathname)) event.waitUntil(forgetAll()); // someone is signing in: no one's copy stays
  if (!isKeptPath(url.pathname)) {
    try {
      return await fetch(event.request);
    } catch {
      return (await caches.match("/offline.html")) || Response.error();
    }
  }
  const copy = await freshCopy(url.pathname);
  const network = fetch(event.request).then((res) => {
    event.waitUntil(keepOrForget(url.pathname, res.clone(), Date.now()));
    return res;
  });
  if (!copy) return network.catch(async () => (await caches.match("/offline.html")) || Response.error());
  // Weak signal or a server error: the copy, rather than a long wait or an error page.
  const slow = new Promise((resolve) => setTimeout(() => resolve(null), SLOW_MS));
  const first = await Promise.race([network.catch(() => null), slow]);
  if (first && first.status < 500) return first;
  event.waitUntil(network.catch(() => null)); // a late answer still refreshes the copy
  return copy;
}

async function keepIfStale(path) {
  const kept = await (await caches.open(VISIT)).match(path);
  if (kept && Date.now() - Date.parse(kept.headers.get("x-onefield-kept-at")) < FRESH_MS) return;
  await fetchAndKeep(path);
}

async function fetchAndKeep(path) {
  const started = Date.now();
  try {
    await keepOrForget(path, await fetch(path, { credentials: "same-origin" }), started);
  } catch {
    // No signal: nothing to keep now.
  }
}

/**
 * Keeps the page if it marks itself as today's open visit. Drops this visit's copies if
 * the page loads fine without the mark, or sends elsewhere (checked out, signed out,
 * removed). A server error or no answer leaves the copy as it was.
 */
async function keepOrForget(path, res, started) {
  const cache = await caches.open(VISIT);
  const movedAway = res.type === "opaqueredirect" || res.redirected || (res.status >= 300 && res.status < 400);
  if (!movedAway && !(res.ok && res.type === "basic")) return; // server error: keep what's there
  const text = movedAway ? "" : await res.text();
  const mark = MARK.exec(text);
  if (!mark) {
    const visit = visitOf(path);
    await cache.delete(visit);
    await cache.delete(`${visit}/samples/new`);
    await cache.delete(`${visit}/setup`);
    return;
  }
  if (started < forgottenAt) return; // checked out or signed out meanwhile
  const visitId = mark[1];
  // One open visit at a time: copies of any other visit go.
  for (const key of await cache.keys()) {
    const kept = await cache.match(key);
    if (kept && kept.headers.get("x-onefield-visit") !== visitId) await cache.delete(key);
  }
  const keptAt = new Date().toISOString();
  // The copy says when it was loaded, for the banner (components/no-signal-banner.tsx): a
  // line that runs as the page opens (the page's own code redraws the rest as it starts).
  const html = text.replace("<head>", `<head><script>self.__onefieldCopyAt=${JSON.stringify(keptAt)}</script>`);
  // The app's own files the page needs (it may never have been opened on this phone).
  await keepBuildFiles(text);
  if (started < forgottenAt) return;
  await cache.put(path, new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "x-onefield-visit": visitId, "x-onefield-kept-at": keptAt } }));
  // The visit's Start a sample screen and morning setup too, so they open with no signal.
  if (visitPath.test(path)) {
    await keepIfStale(`${path}/samples/new`);
    await keepIfStale(`${path}/setup`);
  }
}

/** The page's code and style files (no firm data), so a kept page can start with no signal; old builds' unused files go. */
async function keepBuildFiles(html) {
  const cache = await caches.open(STATIC);
  const files = new Set(html.match(/\/_next\/static\/[^"'\s)\\]+/g) || []);
  for (const f of files) {
    const hit = await cache.match(f);
    try {
      if (hit) await cache.put(f, stamped(hit)); // still in use
      else {
        const res = await fetch(f);
        if (res.ok) await cache.put(f, stamped(res));
      }
    } catch {
      // No signal: it's fetched next time.
    }
  }
  for (const req of await cache.keys()) {
    const p = new URL(req.url).pathname;
    if (!isBuildFile(p) || files.has(p)) continue;
    const at = Date.parse((await cache.match(req))?.headers.get("x-onefield-at") ?? "");
    if (!(Date.now() - at < OLD_FILE_MS)) await cache.delete(req);
  }
}

async function forgetAll() {
  forgottenAt = Date.now();
  await caches.delete(VISIT);
}

async function freshCopy(path) {
  const cache = await caches.open(VISIT);
  const copy = await cache.match(path);
  if (!copy) return null;
  if (!(Date.now() - Date.parse(copy.headers.get("x-onefield-kept-at")) < MAX_AGE_MS)) {
    await cache.delete(path);
    return null;
  }
  return copy;
}
