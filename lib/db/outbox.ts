// Offline step A (owner, 2026-12-31): the live taps (check in, log notes, Start pump,
// Stop pump, check out) wait on this phone when there's no signal, and are sent by
// themselves, in the order they were tapped, when signal comes back. Each keeps its
// tap time and the id made on the phone, so a late send saves the real time and a
// second send can't save twice. A waiting entry is never shown as "Saved".
//
// Kept in this phone's storage until the server confirms it (like a draft: the
// decision of 2026-11-26 lets the phone keep typed text only while it's unsaved).
// Never a new personal-sample worker's name or SSN digits: that start needs signal.
// Sent when the phone says signal is back, when the app is opened again, or on
// "Send now" (never on a timer). Sign-out is blocked while anything waits.
import type { FieldSaveRequest, FieldSaveResult } from "./field-save-types";

export type WaitingRequest = Extract<FieldSaveRequest, { type: "check-in" | "add-note" | "check-out" | "start-sample" | "stop-sample" | "set-clearance-area" }>;

export type Waiting = {
  /** One per entry (the request's type and the id made on the phone). */
  key: string;
  /** Only the person who tapped it can send it. */
  userId: string;
  firmId: string;
  request: WaitingRequest;
  /** When it was put in the list. */
  queuedAt: string;
  /** The server turned it down: its message (kept until the tech removes it). */
  refused: string | null;
};

const TYPES = new Set(["check-in", "add-note", "check-out", "start-sample", "stop-sample", "set-clearance-area"]);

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
  }
}

/** The time the entry happened: the tap, or the time typed with a reason. */
export function timeOf(r: WaitingRequest): string {
  return ("enteredLater" in r && r.enteredLater?.at) || ("tappedAt" in r ? r.tappedAt : "");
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
  }
}

/** Where the list is kept. The browser's storage in the app; a plain variable in tests. */
export type Store = { read(): Waiting[]; write(list: Waiting[]): void };

/** Adds an entry at the end (the same entry twice is kept once). */
export function addWaiting(store: Store, entry: Omit<Waiting, "key" | "queuedAt" | "refused">, nowIso: string): void {
  const key = keyOf(entry.request);
  const list = store.read();
  if (list.some((w) => w.key === key)) return;
  store.write([...list, { ...entry, key, queuedAt: nowIso, refused: null }]);
}

/** This person's entries still to send (not turned down), in order. */
export const stillToSend = (list: Waiting[], userId: string) => list.filter((w) => w.userId === userId && w.refused === null);

export function removeWaiting(store: Store, key: string): void {
  store.write(store.read().filter((w) => w.key !== key));
}

/** What sending one entry gave: saved, no signal (try later), or turned down. */
export type SendResult = FieldSaveResult & { reached?: boolean };

/**
 * Sends this person's entries one by one, oldest first. Saved: removed. No signal or a
 * passing server problem: stops (the rest wait, in order). Turned down: kept with the
 * server's message, and the next ones still go. Reads the list again before each send,
 * so entries added meanwhile go too, in order.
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
    if (result.reached === false || result.tryAgain) return { sent, stopped: true };
    const message = result.message;
    store.write(store.read().map((w) => (w.key === next.key ? { ...w, refused: message } : w)));
  }
}
