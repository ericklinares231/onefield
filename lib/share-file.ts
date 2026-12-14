"use client";
// Sharing or downloading a file from the browser, shared by "Send signed PDF" and
// "Keep a copy on this phone". Phones allow both only from the person's own tap:
// call these directly in the tap's handler, before any other await.

/** Whether this browser can hand this file to the phone's share sheet. */
export const canShareFile = (file: File) => typeof navigator.canShare === "function" && navigator.canShare({ files: [file] });

export type ShareOutcome = "shared" | "closed" | "needs-tap" | "already-open" | "failed";

/** Opens the share sheet with the file. "closed": the person closed it; "needs-tap": the phone wants a fresh tap. */
export async function shareFile(file: File, title?: string): Promise<ShareOutcome> {
  try {
    await navigator.share(title ? { files: [file], title } : { files: [file] });
    return "shared";
  } catch (e) {
    const name = e instanceof DOMException ? e.name : "";
    if (name === "AbortError") return "closed";
    if (name === "NotAllowedError") return "needs-tap";
    if (name === "InvalidStateError") return "already-open";
    return "failed";
  }
}

/** Downloads the file (a link the page clicks itself; the link's address is freed after a minute). */
export function downloadFile(file: File): void {
  const url = URL.createObjectURL(file);
  const a = Object.assign(document.createElement("a"), { href: url, download: file.name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
