"use client";
// "Send signed PDF": opens the phone's share sheet with the signed PDF attached
// (Mail, Messages, …); the person picks who gets it, so OneField never sees
// the address. Where files can't be shared (most computers), the PDF downloads
// and a new email opens with the subject filled in, to attach it. Records only
// that it was sent, by whom and how.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FixProblem, useProblem } from "@/components/fix-problem";
import styles from "@/components/ui.module.css";
import { recordSignedCopySent } from "./actions";

export function SendSignedCopy(props: { firmId: string; jobId: string; visitId: string; signoffId: string; pdfHref: string; subject: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  // A PDF ready to share when the phone needs a second tap (sharing must follow a tap closely).
  const [ready, setReady] = useState<File | null>(null);
  const [problem, setProblem] = useProblem();

  async function record(method: "share_sheet" | "email_app") {
    try {
      const r = await recordSignedCopySent(props.firmId, props.jobId, props.visitId, props.signoffId, method);
      if (!r.ok) return setProblem(`Sent, but not noted in OneField: ${r.message}`);
      router.refresh();
    } catch {
      setProblem("Sent, but not noted in OneField (no connection).");
    }
  }

  async function share(file: File) {
    try {
      await navigator.share({ files: [file], title: props.subject });
      setReady(null);
      await record("share_sheet");
    } catch (e) {
      const name = e instanceof DOMException ? e.name : "";
      if (name === "AbortError") return setReady(null); // closed the share sheet: nothing sent
      if (name === "NotAllowedError") return setReady(file); // the phone wants a fresh tap
      setProblem("The share sheet didn't open. Download the PDF and attach it to an email.");
    }
  }

  async function send() {
    setProblem(null);
    setNote(null);
    setBusy(true);
    try {
      const res = await fetch(props.pdfHref, { cache: "no-store" });
      if (!res.ok) return setProblem((await res.text()) || "The PDF couldn't be made. Try again.");
      const name = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") ?? "")?.[1] ?? "Signed daily log.pdf";
      const file = new File([await res.blob()], name, { type: "application/pdf" });
      if (typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) return await share(file);
      // No file sharing here: download it, then open a new email to attach it to.
      const url = URL.createObjectURL(file);
      const a = Object.assign(document.createElement("a"), { href: url, download: name });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      window.location.href = `mailto:?subject=${encodeURIComponent(props.subject)}`;
      setNote(`The PDF downloaded ("${name}"). Attach it to the new email.`);
      await record("email_app");
    } catch {
      setProblem("The PDF didn't download. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.stack}>
      {ready ? (
        <button type="button" onClick={() => void share(ready)} className={styles.primary}>
          Open the share sheet
        </button>
      ) : (
        <button type="button" onClick={() => void send()} disabled={busy} className={styles.primary}>
          {busy ? "Getting the PDF…" : "Send signed PDF"}
        </button>
      )}
      {note && <span className={styles.muted}>{note}</span>}
      <FixProblem problem={problem} />
    </div>
  );
}
