// OneField's service worker: offline step B (owner, 2026-12-31). Lets today's visit
// screen and its Start a sample screen open with no signal.
//
// What the phone keeps:
// - the app's own files (code, styles, icons; no firm data), so the app can start;
// - a copy of the visit you're checked in to, and its Start a sample screen, only
//   when the page marks itself as that visit (data-onefield-keep, components/
//   keep-on-phone.tsx). Replaced each time it loads with signal; another job's copy is
//   dropped; ignored after a day; deleted at check-out and sign-out (clearAllDrafts).
//   The copy holds what the screen shows: no worker names or SSN digits (initials only).
// With signal, every screen comes fresh from the server; a copy is only shown when
// there's no signal, with a banner saying when it was loaded. Saves (POST) are never
// touched here: they go through the one save function (lib/db/field-save.ts).
const STATIC = "onefield-static";
const VISIT = "onefield-visit";
const MAX_AGE_MS = 24 * 60 * 60 * 1000;
const REFETCH_SAMPLE_MS = 10 * 60 * 1000;
const MARK = /data-onefield-keep="([0-9a-f-]{36})"/;

const visitPath = /^\/firms\/[^/]+\/jobs\/[^/]+\/visit$/;
const samplePath = /^\/firms\/[^/]+\/jobs\/[^/]+\/visit\/samples\/new$/;
const isKeptPath = (p) => visitPath.test(p) || samplePath.test(p);
const isAppFile = (p) => p.startsWith("/_next/static/") || p.startsWith("/brand/") || p === "/icon.svg" || p === "/apple-icon.png" || p === "/favicon.ico";

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(STATIC).then((c) => c.add("/offline.html")));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (isAppFile(url.pathname)) return event.respondWith(appFile(req));
  if (req.mode === "navigate") event.respondWith(navigate(event, url));
});

// The page asks to keep itself (its first load, before this worker was in charge).
self.addEventListener("message", (event) => {
  const path = event.data && event.data.type === "keep" ? String(event.data.path) : null;
  if (path && isKeptPath(path)) event.waitUntil(fetchAndKeep(path));
});

async function appFile(req) {
  const cache = await caches.open(STATIC);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) await cache.put(req, res.clone());
  return res;
}

async function navigate(event, url) {
  try {
    const res = await fetch(event.request);
    if (isKeptPath(url.pathname)) event.waitUntil(keepOrForget(url.pathname, res.clone()));
    return res;
  } catch {
    const copy = isKeptPath(url.pathname) ? await freshCopy(url.pathname) : null;
    if (copy) return copy;
    return (await caches.match("/offline.html")) || Response.error();
  }
}

async function fetchAndKeep(path) {
  try {
    await keepOrForget(path, await fetch(path, { credentials: "same-origin" }));
  } catch {
    // No signal: nothing to keep now.
  }
}

/** Keeps the page if it marks itself as today's open visit; otherwise drops any copy of it. */
async function keepOrForget(path, res) {
  const cache = await caches.open(VISIT);
  const text = res.ok && res.type === "basic" && !res.redirected ? await res.text() : "";
  const mark = MARK.exec(text);
  if (!mark) return void (await cache.delete(path));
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
  await keepAppFiles(text);
  await cache.put(path, new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "x-onefield-visit": visitId, "x-onefield-kept-at": keptAt } }));
  // The visit's Start a sample screen too, so it opens with no signal (not reloaded more than every 10 minutes).
  if (visitPath.test(path)) {
    const sample = `${path}/samples/new`;
    const old = await cache.match(sample);
    const age = old ? Date.now() - Date.parse(old.headers.get("x-onefield-kept-at")) : Infinity;
    if (!(age < REFETCH_SAMPLE_MS) || old.headers.get("x-onefield-visit") !== visitId) await fetchAndKeep(sample);
  }
}

/** The page's code and style files (no firm data), so a kept page can start with no signal. */
async function keepAppFiles(html) {
  const cache = await caches.open(STATIC);
  const files = [...new Set(html.match(/\/_next\/static\/[^"'\s)\\]+/g) || [])];
  for (const f of files) {
    if (await cache.match(f)) continue;
    try {
      const res = await fetch(f);
      if (res.ok) await cache.put(f, res);
    } catch {
      // No signal: it's fetched next time.
    }
  }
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
