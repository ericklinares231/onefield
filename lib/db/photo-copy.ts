"use client";
// Keeps a copy of each field photo on the tech's own phone, as a backup (owner,
// 2026-12-13). Phones let a web page save a file only from the person's own tap, so
// this starts inside the "Save photo" tap. Android phones and computers download it;
// an iPhone opens the share sheet and the tech taps "Save Image" (Apple's button: the
// app can't tap it). The copy is the cleaned one (no location). On by default; each
// phone can turn it off (kept on this phone only: a convenience, not a record).

import { canShareFile, downloadFile, shareFile } from "@/lib/share-file";
import { photoContentType } from "./photo-storage";

const KEY = "onefield-keep-photo-copy";
/** The choice when this phone's storage can't hold it (full, or private browsing). */
let fallback: boolean | null = null;
const listeners = new Set<() => void>();

export function keepCopyOn(): boolean {
  if (fallback !== null) return fallback;
  try {
    return localStorage.getItem(KEY) !== "off";
  } catch {
    return true;
  }
}

export function setKeepCopy(on: boolean): void {
  fallback = on; // used first, so the switch always works even if storage refuses
  try {
    localStorage.setItem(KEY, on ? "on" : "off");
  } catch {
    // Storage full or switched off: the choice lasts until the page closes.
  }
  for (const l of listeners) l();
}

/** For useSyncExternalStore: re-reads the setting when it changes. */
export function onKeepCopyChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** "kept": downloaded or saved; "closed": the tech closed the share sheet; "failed": nothing kept (say so). */
export type CopyOutcome = "kept" | "closed" | "failed";

/**
 * Starts keeping the copy. Call it first thing in the tap's handler: the share sheet or
 * download starts before the first await, as the phone requires.
 */
export async function keepCopyOnPhone(bytes: Uint8Array, kind: "jpeg" | "png", name: string): Promise<CopyOutcome> {
  const fileName = `${name.replace(/[^\w .-]+/g, "").trim().slice(0, 60) || "OneField photo"}.${kind === "png" ? "png" : "jpg"}`;
  const file = new File([bytes as BlobPart], fileName, { type: photoContentType(kind) });
  // Android phones and computers download; a touch device that isn't Android (iPhone, iPad) shares.
  const phoneShare = navigator.maxTouchPoints > 0 && !/Android/i.test(navigator.userAgent) && canShareFile(file);
  if (!phoneShare) {
    downloadFile(file);
    return "kept";
  }
  const outcome = await shareFile(file);
  return outcome === "shared" ? "kept" : outcome === "closed" ? "closed" : "failed";
}
