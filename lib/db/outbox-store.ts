"use client";
// The phone's side of the "Waiting to send" list (lib/db/outbox.ts): kept in this
// browser's storage, watched by the screens, and sent in order through the one save
// function every field screen uses.
import { createContext, useSyncExternalStore } from "react";
import { saveField } from "./use-field-save";
import { addWaiting, heldBehind, keyOf, sendInOrder, stillToSend, type Store, type Waiting, type WaitingRequest } from "./outbox";

const KEY = "onefield.outbox";
const CHANGED = "onefield-outbox-changed";
/** Fired after a send saved anything, whoever started it: the screen reloads its data. */
export const SENT = "onefield-outbox-sent";
const EMPTY: Waiting[] = [];

/** The signed-in person on a screen that lets live taps wait (components/outbox-provider). */
export const WaitingUser = createContext<string | null>(null);

let cachedRaw: string | null = null;
let cached: Waiting[] = EMPTY;

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function parse(raw: string | null): Waiting[] {
  if (raw === cachedRaw) return cached;
  cachedRaw = raw;
  try {
    const list = raw ? (JSON.parse(raw) as unknown) : [];
    cached = Array.isArray(list) ? (list as Waiting[]) : EMPTY;
  } catch {
    cached = EMPTY;
  }
  return cached;
}

export const phoneStore: Store = {
  read: () => (typeof window === "undefined" ? EMPTY : parse(readRaw())),
  write(list) {
    try {
      if (list.length === 0) window.localStorage.removeItem(KEY);
      else window.localStorage.setItem(KEY, JSON.stringify(list));
    } catch {
      // Storage switched off (private browsing): the entry can't wait. The form says so.
    }
    window.dispatchEvent(new Event(CHANGED));
  },
};

/** Puts an entry in the list; false if this phone can't keep it (storage off or full). */
export function keepWaiting(userId: string, firmId: string, request: WaitingRequest): boolean {
  addWaiting(phoneStore, { userId, firmId, request }, new Date().toISOString());
  return phoneStore.read().some((w) => w.key === keyOf(request) && w.refused === null);
}

export const hasWaiting = (userId: string) => stillToSend(phoneStore.read(), userId).length > 0;

/** Would this save wait behind one the server turned down (a briefing, or setup before a check-out)? */
export const wouldBeHeld = (userId: string, request: WaitingRequest) => heldBehind(phoneStore.read(), userId, request);

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGED, onChange);
  window.addEventListener("storage", onChange); // another tab changed it
  return () => {
    window.removeEventListener(CHANGED, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** Every entry kept on this phone, updated as it changes. */
export function useWaitingList(): Waiting[] {
  return useSyncExternalStore(subscribe, phoneStore.read, () => EMPTY);
}

let running: Promise<{ sent: number; stopped: boolean }> | null = null;

/** Sends this person's entries in order (one run at a time in this tab). */
export function sendWaiting(userId: string): Promise<{ sent: number; stopped: boolean }> {
  running ??= sendInOrder(phoneStore, userId, (w) => saveField(w.firmId, w.request))
    .then((r) => {
      if (r.sent > 0) window.dispatchEvent(new Event(SENT));
      return r;
    })
    .finally(() => {
      running = null;
    });
  return running;
}
