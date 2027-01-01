"use client";
// How field screens save. Sends the request to the server; if the server
// can't be reached, the screen keeps everything and shows "Not saved, tap to
// retry", and the failure is remembered on this phone (times and ids only,
// never what was typed) so it can be reported with the next save that works.
// On a screen that lets live taps wait (offline step A, lib/db/outbox.ts), a check
// in, note, Start or Stop pump or check out with no signal goes into the phone's
// "Waiting to send" list instead, and is sent by itself when signal comes back; so is
// morning setup (offline step B2).
import { useContext, useState } from "react";
import { fieldSaveAction } from "./field-save-action";
import type { FailedAttempt, FieldSaveRequest, FieldSaveResult } from "./field-save-types";
import { canWait, type WaitingRequest } from "./outbox";
import { hasWaiting, keepWaiting, sendWaiting, WaitingUser, wouldBeHeld } from "./outbox-store";
import { rememberConfirmed } from "./use-setup-data";

const STORE_KEY = "onefield.failedSaves";
const MAX_KEPT = 20;

function readFailures(): FailedAttempt[] {
  try {
    const raw = window.localStorage.getItem(STORE_KEY);
    const list = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(list) ? (list as FailedAttempt[]).slice(0, MAX_KEPT) : [];
  } catch {
    return [];
  }
}

function writeFailures(list: FailedAttempt[]): void {
  try {
    if (list.length === 0) window.localStorage.removeItem(STORE_KEY);
    else window.localStorage.setItem(STORE_KEY, JSON.stringify(list.slice(-MAX_KEPT)));
  } catch {
    // Storage can be unavailable (private browsing); the save still works.
  }
}

export const NOT_SAVED = "Not saved. Check your connection and tap to retry.";

/**
 * No signal: the request never got an answer (the browser's fetch fails with a TypeError,
 * it was cut off, or the phone says it's offline). Any other error (the server failed, or the page is
 * from before an update) reached the server: it's shown, and never left waiting.
 */
const noSignal = (e: unknown) =>
  e instanceof TypeError ||
  // Cut off by the page reloading or closing: unknown whether it arrived, so sent again (same id: never twice).
  (e instanceof DOMException && e.name === "AbortError") ||
  (typeof navigator !== "undefined" && navigator.onLine === false);

/** `reached: false`: the server couldn't be reached (no signal). */
export async function saveField(firmId: string, request: FieldSaveRequest): Promise<FieldSaveResult & { reached?: boolean }> {
  const deviceOnline = typeof navigator === "undefined" ? null : navigator.onLine;
  // Only this firm's failures go with this firm's save; others wait for their own firm.
  const mine = (f: FailedAttempt) => (f.firmId ?? firmId) === firmId;
  // At most 20 at a time (what the server logs per save); the rest go with the next saves.
  const earlier = readFailures().filter(mine).slice(0, 20);
  try {
    const result = await fieldSaveAction(firmId, request, { deviceOnline, earlierFailures: earlier });
    // Forget them only once the server's log has them.
    if (result.earlierLogged) writeFailures(readFailures().filter((f) => !earlier.some((e) => e.triedAt === f.triedAt && e.action === f.action)));
    if (result.ok) rememberConfirmed(request);
    return result;
  } catch (e) {
    rememberFailedAttempt(firmId, request, e);
    return noSignal(e) ? { ok: false, message: NOT_SAVED, reached: false } : { ok: false, message: NOT_SAVED, tryAgain: true };
  }
}

/** Remembers a save that never reached the server (times and ids only), for the next save that works. */
export function rememberFailedAttempt(firmId: string, request: FieldSaveRequest, e: unknown): void {
  writeFailures([
    ...readFailures(),
    {
      firmId,
      action: request.type,
      jobId: request.type === "check-in" ? request.jobId : null,
      visitId: request.visitId,
      triedAt: new Date().toISOString(),
      deviceOnline: typeof navigator === "undefined" ? null : navigator.onLine,
      error: String(e).slice(0, 200),
    },
  ]);
}


type SaveState =
  | { status: "idle" }
  | { status: "saving"; request: FieldSaveRequest }
  | { status: "failed"; request: FieldSaveRequest; message: string }
  | { status: "waiting"; request: WaitingRequest };

const EARLIER_FIRST = "Earlier entries are still waiting to be sent (Waiting to send, on the visit screen). Get signal, then tap Retry.";

/** The phone can't keep it (storage switched off): the usual retry message. */
const CANT_KEEP = "Not saved, and this phone can't keep it for later (private browsing?). Check your connection and tap to retry.";

/**
 * For a field screen: save, and on failure keep the exact same request
 * (same ids, same tapped time) so "tap to retry" sends it again unchanged.
 * Returns "saved" once the server confirms, "waiting" when a live tap went into the
 * phone's "Waiting to send" list (never shown as saved), or false.
 */
export function useFieldSave(firmId: string) {
  const userId = useContext(WaitingUser);
  const [state, setState] = useState<SaveState>({ status: "idle" });
  // When the server last confirmed a save, for "Saved ✓ 6:42" (never shown before it confirms).
  const [savedAt, setSavedAt] = useState<string | null>(null);

  function wait(request: WaitingRequest): "waiting" | false {
    if (!userId || !keepWaiting(userId, firmId, request)) {
      setState({ status: "failed", request, message: CANT_KEEP });
      return false;
    }
    setState({ status: "waiting", request });
    return "waiting";
  }

  async function run(request: FieldSaveRequest): Promise<"saved" | "waiting" | false> {
    setSavedAt(null);
    // Earlier taps still waiting, or one it builds on was turned down: this one goes after them, so they're saved in order.
    if (userId && canWait(request) && (hasWaiting(userId) || wouldBeHeld(userId, request))) {
      const w = wait(request);
      void sendWaiting(userId);
      return w;
    }
    // A save that can't wait (a new worker's sample) never goes ahead of waiting taps.
    if (userId && hasWaiting(userId)) {
      setState({ status: "saving", request });
      await sendWaiting(userId);
      if (hasWaiting(userId)) {
        setState({ status: "failed", request, message: EARLIER_FIRST });
        return false;
      }
    }
    setState({ status: "saving", request });
    const result = await saveField(firmId, request);
    if (result.ok) {
      setState({ status: "idle" });
      setSavedAt(new Date().toISOString());
      return "saved";
    }
    if (result.reached === false && userId && canWait(request)) return wait(request);
    setState({ status: "failed", request, message: result.message });
    return false;
  }

  return {
    state,
    savedAt,
    run,
    retry: () => (state.status === "failed" ? run(state.request) : Promise.resolve(false as const)),
    reset: () => setState({ status: "idle" }),
  };
}

/** "14:30" typed on the phone → that time today (or yesterday, if today's would be in the future). */
export function typedTimeToIso(hhmm: string): string | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm);
  if (!m) return null;
  const d = new Date();
  d.setHours(Number(m[1]), Number(m[2]), 0, 0);
  if (d.getTime() > Date.now() + 2 * 60 * 1000) d.setDate(d.getDate() - 1);
  return d.toISOString();
}
