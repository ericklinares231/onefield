"use client";
// "Send signed PDF": opens the phone's share sheet with the signed PDF attached
// (Mail, Messages, …); the person picks who gets it, so OneField never sees
// the address. Where files can't be shared (most computers), the PDF downloads
// and a new email opens with the subject filled in, to attach it. Records only
// that it was sent, by whom and how; a record that didn't save can be retried.
// Used for signed daily logs and signed final reports: each passes its own `record`.
import type { SendMethod } from "@/lib/send-method";
import { canShareFile, downloadFile, shareFile } from "@/lib/share-file";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FixProblem, useProblem } from "@/components/fix-problem";
import styles from "@/components/ui.module.css";
import { LoadingMark } from "@/components/loading-mark";
type Method = SendMethod;
/** Notes in OneField that the signed copy was sent (a server action bound to that copy). */
export type RecordSend = (method: SendMethod) => Promise<{ ok: true } | { ok: false; message: string }>;

export function SendSignedCopy(props: { record: RecordSend; pdfHref: string; subject: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  // A PDF ready to share when the phone needs a second tap (sharing must follow a tap closely).
  const [ready, setReady] = useState<File | null>(null);
  // Sent, but the note in OneField didn't save: tap to retry.
  const [unrecorded, setUnrecorded] = useState<Method | null>(null);
  const [problem, setProblem] = useProblem();

  async function record(method: Method) {
    setUnrecorded(null);
    try {
      const r = await props.record(method);
      if (!r.ok) {
        setUnrecorded(method);
        return setProblem(`Sent, but not noted in OneField: ${r.message}`);
      }
      setProblem(null);
      router.refresh();
    } catch {
      setUnrecorded(method);
      setProblem("Sent, but not noted in OneField. Tap to retry.");
    }
  }

  async function share(file: File) {
    setBusy(true);
    try {
      const outcome = await shareFile(file, props.subject);
      if (outcome === "shared") {
        setReady(null);
        await record("share_sheet");
      } else if (outcome === "closed") setReady(null); // closed the share sheet: nothing sent
      else if (outcome === "needs-tap") setReady(file); // the phone wants a fresh tap
      else if (outcome === "failed") setProblem("The share sheet didn't open. Use Download as PDF and attach it to an email.");
      // "already-open": a share sheet is already open; nothing to do
    } finally {
      setBusy(false);
    }
  }

  async function send() {
    setProblem(null);
    setNote(null);
    setBusy(true);
    let file: File;
    try {
      // Never follow a redirect: an expired sign-in would hand back the sign-in page, not the PDF.
      const res = await fetch(props.pdfHref, { cache: "no-store", redirect: "manual" });
      const type = res.headers.get("Content-Type") ?? "";
      if (res.type === "opaqueredirect" || res.status === 0) return setProblem("You've been signed out. Reload the page and sign in again.");
      if (!res.ok || !type.startsWith("application/pdf")) {
        // The route's own messages are plain text; anything else gets a fixed message.
        const text = type.startsWith("text/plain") && (res.status === 409 || res.status === 422) ? await res.text() : "";
        return setProblem(text || "The PDF couldn't be made. Reload the page and try again.");
      }
      const name = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") ?? "")?.[1] ?? "Signed daily log.pdf";
      file = new File([await res.blob()], name, { type: "application/pdf" });
    } catch {
      return setProblem("The PDF didn't download. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
    if (canShareFile(file)) return share(file);
    // No file sharing here: download it, then open a new email to attach it to.
    downloadFile(file);
    window.location.href = `mailto:?subject=${encodeURIComponent(props.subject)}`;
    setNote(`The PDF downloaded ("${file.name}"). Attach it to the new email.`);
    await record("email_app");
  }

  return (
    <div className={styles.stack}>
      {ready ? (
        <button type="button" onClick={() => void share(ready)} disabled={busy} className={styles.primary}>
          Open the share sheet
        </button>
      ) : (
        <button type="button" onClick={() => void send()} disabled={busy} className={styles.primary}>
          {busy ? <><LoadingMark onOrange />Getting the PDF…</> : "Send signed PDF"}
        </button>
      )}
      {note && <span className={styles.muted}>{note}</span>}
      <FixProblem problem={problem} />
      {unrecorded && (
        <button type="button" onClick={() => void record(unrecorded)} className={styles.secondary}>
          Not saved, tap to retry
        </button>
      )}
    </div>
  );
}
