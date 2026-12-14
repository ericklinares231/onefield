"use client";
// Keeps a copy of each field photo on the tech's own phone, as a backup (owner,
// 2026-12-13). Phones let a web page save a file only from the person's own tap, so
// this runs inside the "Save photo" tap: on Android the copy downloads; on iPhone the
// share sheet opens and the tech taps "Save Image" (Apple's button: the app can't tap
// it). The copy is the cleaned one (no location). On by default; each phone can turn
// it off (kept on this phone only: a convenience, not a record).

import { photoContentType } from "./photo-storage";

const KEY = "onefield-keep-photo-copy";

export function keepCopyOn(): boolean {
  try {
    return localStorage.getItem(KEY) !== "off";
  } catch {
    return fallback ?? true;
  }
}

let fallback: boolean | null = null;
const listeners = new Set<() => void>();

export function setKeepCopy(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? "on" : "off");
  } catch {
    // Storage switched off (private browsing): the choice lasts until the page closes.
    fallback = on;
  }
  for (const l of listeners) l();
}

/** For useSyncExternalStore: re-reads the setting when it changes. */
export function onKeepCopyChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Starts saving the copy. Call it directly in the tap's handler (before any await), or the phone refuses. */
export function saveCopyToPhone(bytes: Uint8Array, kind: "jpeg" | "png", name: string): void {
  const type = photoContentType(kind);
  const fileName = `${name.replace(/[^\w .-]+/g, "").trim().slice(0, 60) || "OneField photo"}.${kind === "png" ? "png" : "jpg"}`;
  const file = new File([bytes as BlobPart], fileName, { type });
  const android = /Android/i.test(navigator.userAgent);
  if (!android && typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
    // Closing the sheet without saving is fine: the photo still saves to OneField.
    navigator.share({ files: [file] }).catch(() => {});
    return;
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
