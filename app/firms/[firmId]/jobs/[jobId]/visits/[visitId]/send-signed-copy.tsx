"use client";
// "Send signed PDF": opens the phone's share sheet with the signed PDF attached
// (Mail, Messages, …); the person picks who gets it, so OneField never sees
// the address. Where files can't be shared (most computers), the PDF downloads
// and a new email opens with the subject filled in, to attach it. Records only
// that it was sent, by whom and how; a record that didn't save can be retried.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FixProblem, useProblem } from "@/components/fix-problem";
import styles from "@/components/ui.module.css";
import { recordSignedCopySent } from "./actions";

type Method = "share_sheet" | "email_app";

export function SendSignedCopy(props: { firmId: string; jobId: string; visitId: string; signoffId: string; pdfHref: string; subject: string }) {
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
      const r = await recordSignedCopySent(props.firmId, props.jobId, props.visitId, props.signoffId, method);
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
      await navigator.share({ files: [file], title: props.subject });
      setReady(null);
      await record("share_sheet");
    } catch (e) {
      const name = e instanceof DOMException ? e.name : "";
      if (name === "AbortError") return setReady(null); // closed the share sheet: nothing sent
      if (name === "NotAllowedError") return setReady(file); // the phone wants a fresh tap
      if (name === "InvalidStateError") return; // a share sheet is already open
      setProblem("The share sheet didn't open. Use Download as PDF and attach it to an email.");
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
      setBusy(false);
      return setProblem("The PDF didn't download. Check your connection and try again.");
    }
    setBusy(false);
    if (typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) return share(file);
    // No file sharing here: download it, then open a new email to attach it to.
    const url = URL.createObjectURL(file);
    const a = Object.assign(document.createElement("a"), { href: url, download: file.name });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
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
          {busy ? "Getting the PDF…" : "Send signed PDF"}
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
