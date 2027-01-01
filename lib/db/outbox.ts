// Offline step A (owner, 2026-12-31): the live taps (check in, log notes, Start pump,
// Stop pump, check out) wait on this phone when there's no signal, and are sent by
// themselves, in the order they were tapped, when signal comes back. Each keeps its
// tap time and the id made on the phone, so a late send saves the real time and a
// second send can't save twice. A waiting entry is never shown as "Saved".
//
// Kept in this phone's storage until the server confirms it (like a draft: the
// decision of 2026-11-26 lets the phone keep typed text only while it's unsaved).
// Step B2 (owner, 2027-01-01) adds morning setup: briefing, today's scope, scope change,
// inspection ("Authorize work" too, only on a passing reading) and re-check. One that
// builds on a turned-down entry is held behind it, and so is the check-out.
// Never a new personal-sample worker's name or SSN digits: that start needs signal.
// Sent when the phone says signal is back, when the app is opened again, or on
// "Send now" (never on a timer). Sign-out is blocked while anything waits.
import type { FieldSaveRequest, FieldSaveResult } from "./field-save-types";

/** Morning setup's saves (offline step B2). */
export type SetupRequest = Extract<FieldSaveRequest, { type: "save-briefing" | "save-scope" | "save-scope-change" | "save-inspection" | "save-recheck" }>;
export type WaitingRequest = SetupRequest | Extract<FieldSaveRequest, { type: "check-in" | "add-note" | "check-out" | "start-sample" | "stop-sample" | "set-clearance-area" }>;

export type Waiting = {
  /** One per entry (the request's type and the id made on the phone). */
  key: string;
  /** Only the person who tapped it can send it. */
  userId: string;
  firmId: string;
  request: WaitingRequest;
  /** When it was put in the list. */
  queuedAt: string;
  /** The server turned it down: its message (kept until the tech removes it or tries again). */
  refused: string | null;
  /** Sends that reached the server but hit a passing problem (the database); 3 and it's shown. */
  tries?: number;
};

/** After 3 sends that reached the server but weren't saved, the tech is told (it doesn't hold up the rest). */
export const MAX_TRIES = 3;
export const NOT_SENT_AFTER_TRIES = "OneField couldn't save this (tried 3 times). Tap Try again, or reload the page first.";

const SETUP_TYPES = new Set(["save-briefing", "save-scope", "save-scope-change", "save-inspection", "save-recheck"]);
const TYPES = new Set(["check-in", "add-note", "check-out", "start-sample", "stop-sample", "set-clearance-area", ...SETUP_TYPES]);

export const isSetupRequest = (r: FieldSaveRequest): r is SetupRequest => SETUP_TYPES.has(r.type);

/** Whether this save can wait on the phone (a new worker's details never do). */
export function canWait(r: FieldSaveRequest): r is WaitingRequest {
  if (!TYPES.has(r.type)) return false;
  return !(r.type === "start-sample" && r.worker?.kind === "new");
}

export function keyOf(r: WaitingRequest): string {
  switch (r.type) {
    case "check-in":
    case "check-out":
      return `${r.type}:${r.visitId}`;
    case "add-note":
      return `${r.type}:${r.lineId}`;
    case "start-sample":
    case "stop-sample":
      return `${r.type}:${r.sampleId}`;
    case "set-clearance-area":
      return `${r.type}:${r.areaId}`;
    case "save-briefing":
      return `${r.type}:${r.briefingId}`;
    case "save-scope":
      // Adding to today's scope later reuses the scope's id: each batch of items is its own entry.
      return `${r.type}:${r.scopeId}:${r.items[0]?.id ?? "none"}`;
    case "save-scope-change":
      return `${r.type}:${r.changeId}`;
    case "save-inspection":
      return `${r.type}:${r.inspectionId}`;
    case "save-recheck":
      return `${r.type}:${r.recheckId}`;
  }
}

/** The ids other entries can build on. */
function provides(r: WaitingRequest): string[] {
  switch (r.type) {
    case "save-briefing":
      return [r.briefingId];
    case "save-scope":
      return [...r.items.map((i) => i.id), ...r.newMaterials.map((m) => m.id)];
    case "save-scope-change":
      return [r.materialRowId];
    case "save-inspection":
      return [r.inspectionId];
    default:
      return [];
  }
}

function needs(r: WaitingRequest): string[] {
  switch (r.type) {
    case "save-scope":
      return [r.briefingId, ...r.items.flatMap((i) => (i.materialId ? [i.materialId] : []))];
    case "save-scope-change":
      return [r.scopeItemId];
    case "save-inspection":
      return [r.briefingId];
    case "save-recheck":
      return [r.inspectionId];
    default:
      return [];
  }
}

/**
 * The entries held behind one the server turned down: what builds on it (one thing to
 * fix, not three), and the check-out while any of the visit's setup is stuck (after it
 * the visit takes no more entries). One pass over the list: a day's entries can be many.
 */
export function heldKeys(list: Waiting[], userId: string): Set<string> {
  const held = new Set<string>();
  const stuckIds = new Set<string>();
  const stuckVisits = new Set<string>();
  const mine = list.filter((w) => w.userId === userId);
  for (const w of mine) {
    if (w.request.type === "check-out") continue;
    if (w.refused === null) {
      if (!needs(w.request).some((id) => stuckIds.has(id))) continue;
      held.add(w.key);
    }
    for (const id of provides(w.request)) stuckIds.add(id);
    if (isSetupRequest(w.request)) stuckVisits.add(w.request.visitId);
  }
  for (const w of mine) if (w.request.type === "check-out" && w.refused === null && stuckVisits.has(w.request.visitId)) held.add(w.key);
  return held;
}

/** Would this entry wait behind one the server turned down, if it were added now? */
export function heldBehind(list: Waiting[], userId: string, request: WaitingRequest): boolean {
  const key = keyOf(request);
  return heldKeys([...list.filter((w) => w.key !== key), { key, userId, firmId: "", request, queuedAt: "", refused: null }], userId).has(key);
}

/** The time the entry happened: the tap, or the time typed with a reason (a containment size has none: when it was kept). */
export function timeOf(w: Pick<Waiting, "request" | "queuedAt">): string {
  const r = w.request;
  return ("enteredLater" in r && r.enteredLater?.at) || ("tappedAt" in r ? r.tappedAt : "") || w.queuedAt;
}

/** What the entry is, in a few words, for the list on screen. */
export function describe(r: WaitingRequest): string {
  switch (r.type) {
    case "check-in":
      return "Check in";
    case "add-note":
      return `Note: ${r.body.trim().length > 80 ? `${r.body.trim().slice(0, 80)}…` : r.body.trim()}`;
    case "check-out":
      return "Check out";
    case "start-sample":
      return r.flowPre === null ? `Field blank · ${r.workArea}` : `Start pump · ${r.sampleType} · ${r.workArea} · ${r.location}`;
    case "stop-sample":
      return `Stop pump · post flow ${r.flowPost} LPM`;
    case "set-clearance-area":
      return `Containment size · ${r.workArea} · ${r.squareFeet} SF`;
    case "save-briefing":
      return `Supervisor briefing · ${r.workArea} · ${r.answers.supervisorName}`;
    case "save-scope":
      return `Today's scope · ${r.noRemoval ? "no removal today" : `${r.items.length} ${r.items.length === 1 ? "material" : "materials"}`}`;
    case "save-scope-change":
      return `Scope change · ${r.material} · ${r.location} · approved by ${r.approvedBy}`;
    case "save-inspection":
      return `Pre-work inspection${"typed" in r.manometer ? ` · manometer ${r.manometer.typed}` : ""} · ${r.workAuthorized ? "work authorized" : "work not authorized"}`;
    case "save-recheck":
      return `Re-check${r.typed === null ? "" : ` · manometer ${r.typed}`} · fixed: ${r.fix} · ${r.workAuthorized ? "work authorized" : "work still stopped"}`;
  }
}

/** Where the list is kept. The browser's storage in the app; a plain variable in tests. */
export type Store = { read(): Waiting[]; write(list: Waiting[]): void };

/**
 * Adds an entry at the end (the same entry twice is kept once). One the server turned
 * down is replaced by the new try (e.g. Stop pump done again after a refusal), at the end.
 */
export function addWaiting(store: Store, entry: Omit<Waiting, "key" | "queuedAt" | "refused" | "tries">, nowIso: string): void {
  const key = keyOf(entry.request);
  const list = store.read();
  if (list.some((w) => w.key === key && w.refused === null)) return;
  const rest = list.filter((w) => w.key !== key);
  const added = { ...entry, key, queuedAt: nowIso, refused: null };
  // Setup redone while the check-out waits goes before it: once the visit is closed it would be refused.
  const out = isSetupRequest(entry.request) ? rest.findIndex((w) => w.key === `check-out:${entry.request.visitId}` && w.refused === null) : -1;
  store.write(out === -1 ? [...rest, added] : [...rest.slice(0, out), added, ...rest.slice(out)]);
}

/** "Try again" on a turned-down entry: back in the list to send, where it was. */
export function retryWaiting(store: Store, key: string): void {
  store.write(store.read().map((w) => (w.key === key ? { ...w, refused: null, tries: 0 } : w)));
}

/** This person's entries still to send (not turned down, or held behind one that was), in order. */
export function stillToSend(list: Waiting[], userId: string): Waiting[] {
  const held = heldKeys(list, userId);
  return list.filter((w) => w.userId === userId && w.refused === null && !held.has(w.key));
}

export function removeWaiting(store: Store, key: string): void {
  store.write(store.read().filter((w) => w.key !== key));
}

/** What sending one entry gave: saved, no signal (try later), or turned down. */
export type SendResult = FieldSaveResult & { reached?: boolean };

/**
 * Sends this person's entries one by one, oldest first. Saved: removed. No signal: stops
 * (the rest wait, in order). A passing server problem: stops too, but after 3 such
 * tries the entry is shown as not saved, so one stuck entry can't hold up the rest.
 * Turned down: kept with the server's message, and the next ones still go. Reads the
 * list again before each send, so entries added meanwhile go too, in order.
 */
export async function sendInOrder(store: Store, userId: string, send: (w: Waiting) => Promise<SendResult>): Promise<{ sent: number; stopped: boolean }> {
  let sent = 0;
  const tried = new Set<string>();
  for (;;) {
    const next = stillToSend(store.read(), userId).find((w) => !tried.has(w.key));
    if (!next) return { sent, stopped: false };
    tried.add(next.key);
    const result = await send(next);
    if (result.ok) {
      removeWaiting(store, next.key);
      sent += 1;
      continue;
    }
    if (result.reached === false) return { sent, stopped: true };
    const tries = (next.tries ?? 0) + 1;
    if (result.tryAgain && tries < MAX_TRIES) {
      store.write(store.read().map((w) => (w.key === next.key ? { ...w, tries } : w)));
      return { sent, stopped: true };
    }
    const message = result.tryAgain ? NOT_SENT_AFTER_TRIES : result.message;
    store.write(store.read().map((w) => (w.key === next.key ? { ...w, refused: message } : w)));
  }
}
