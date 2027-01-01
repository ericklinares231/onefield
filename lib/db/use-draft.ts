"use client";
// Resume where you left off (CLAUDE.md field rule 4): a form's answers, its
// ids and the screen it was on are kept on this phone until the server
// confirms the save. Then the draft is deleted. Check-out and sign-out delete
// every draft. Drafts older than a day are ignored. Decided 2026-11-26: the
// phone may keep what was typed only while it is unsaved.
import { useCallback, useEffect, useRef, useState } from "react";
import { dropAllPhotoDrafts } from "./photo-draft";

const PREFIX = "onefield.draft.";
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

type Stored<T> = { at: number; value: T };

function read<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    if (!raw) return null;
    const stored = JSON.parse(raw) as Stored<T>;
    if (typeof stored?.at !== "number" || Date.now() - stored.at > MAX_AGE_MS) {
      window.localStorage.removeItem(PREFIX + key);
      return null;
    }
    return stored.value;
  } catch {
    return null;
  }
}

function write<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(PREFIX + key, JSON.stringify({ at: Date.now(), value } satisfies Stored<T>));
  } catch {
    // Storage can be full or switched off (private browsing); the form still works.
  }
}

/** Deletes every draft on this phone (after check-out and before sign-out), photos and the kept copy of the visit included; resolves when done. */
export async function clearAllDrafts(): Promise<void> {
  try {
    // The copy of today's visit kept for no signal (public/sw.js, offline step B); the
    // worker is told too, so a reload it's in the middle of can't put it back.
    navigator.serviceWorker?.controller?.postMessage({ type: "forget" });
    if ("caches" in window) await caches.delete("onefield-visit");
  } catch {
    // Nothing kept.
  }
  try {
    for (const k of Object.keys(window.localStorage)) if (k.startsWith(PREFIX)) window.localStorage.removeItem(k);
  } catch {
    // Nothing to clear.
  }
  await dropAllPhotoDrafts();
}

/**
 * Like useState, but kept on the phone under `key` until clear() is called.
 * `restored` is true when the form came back from a saved draft.
 */
export function useDraft<T>(key: string, initial: () => T) {
  const [value, setValue] = useState<T>(initial);
  const [restored, setRestored] = useState(false);
  const loaded = useRef(false);
  const initialRef = useRef(initial);
  // The untouched starting value: never stored, so a blank form isn't a "draft".
  const blank = useRef<T>(value);

  // Read the draft once, after the page has loaded on the phone.
  useEffect(() => {
    const saved = read<T>(key);
    if (saved !== null) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restoring from phone storage happens once, after load
      setValue(saved);
      setRestored(true);
    }
    loaded.current = true;
  }, [key]);

  useEffect(() => {
    if (loaded.current && value !== blank.current) write(key, value);
  }, [key, value]);

  // After a confirmed save: delete the draft and start a fresh form (new ids).
  const clear = useCallback(() => {
    try {
      window.localStorage.removeItem(PREFIX + key);
    } catch {
      // Nothing to clear.
    }
    const fresh = initialRef.current();
    blank.current = fresh;
    setValue(fresh);
    setRestored(false);
  }, [key]);

  return { value, setValue, clear, restored };
}
