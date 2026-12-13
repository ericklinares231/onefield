"use client";
// "Review and sign" on a visit record, for reviewers and admins: what still
// blocks signing, or Sign with the saved signature (asks first: signing is a
// record that can't be taken back). Signed, or changed since signed: says so.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Flag } from "@/components/flag";
import { FixProblem, useProblem } from "@/components/fix-problem";
import { LocalTime } from "@/components/local-time";
import f from "@/components/field.module.css";
import styles from "@/components/ui.module.css";
import type { SignStatus } from "@/lib/reports/signoff";
import { signVisitLog } from "./actions";
import { SendSignedCopy } from "./send-signed-copy";

export function SignPanel(props: {
  firmId: string;
  jobId: string;
  visitId: string;
  status: SignStatus;
  blockers: string[];
  /** The hash of the log on screen: signing refuses if it changed meanwhile. */
  hash: string;
  signer: { name: string | null; signature: string | null };
  signatureHref: string;
  /** Every signed copy, newest first, each downloadable as it was signed (Word and PDF). */
  signedCopies: { id: string; signedAt: string; by: string; href: string; pdfHref: string }[];
  /** The signed copy that matches the visit now, to send; null when not signed as it is. */
  send: { signoffId: string; pdfHref: string; subject: string } | null;
  /** When signed copies were sent, newest first (never to whom); null when the list couldn't load. */
  sent: { id: string; at: string; by: string; how: "share_sheet" | "email_app" }[] | null;
}) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useProblem();
  const { status, blockers, signer } = props;

  async function sign() {
    setProblem(null);
    setBusy(true);
    try {
      const r = await signVisitLog(props.firmId, props.jobId, props.visitId, props.hash, -new Date().getTimezoneOffset());
      if (!r.ok) return setProblem(r.message);
      setAsking(false);
      router.refresh();
    } catch {
      setProblem("Not signed. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={`${styles.card} ${styles.stack}`}>
      <h2 className={styles.h2}>Review and sign</h2>
      {status.kind === "signed" && (
        <Flag kind="ok">
          Signed by {status.by}, <LocalTime iso={status.at} withDate />. The download is the signed copy.
        </Flag>
      )}
      {status.kind === "changed" && (
        <Flag kind="review">
          Changed since {status.by} signed it (<LocalTime iso={status.at} withDate />). Check it and sign again.
        </Flag>
      )}
      {status.kind !== "signed" && blockers.length > 0 && (
        <Flag kind="review">
          <span style={{ whiteSpace: "pre-wrap" }}>{`Not ready to sign:\n- ${blockers.join("\n- ")}`}</span>
        </Flag>
      )}
      {status.kind !== "signed" && blockers.length === 0 && (
        <>
          {!signer.name && <Flag kind="fix">Add your full name first (Team page): it goes on the signed report.</Flag>}
          {signer.name && !signer.signature && (
            <Link href={props.signatureHref} className={`${styles.primary} ${f.buttonLink}`}>
              Set up your signature
            </Link>
          )}
          {signer.name && signer.signature && !asking && (
            <button type="button" onClick={() => setAsking(true)} className={styles.primary}>
              Sign the daily log
            </button>
          )}
          {signer.name && signer.signature && asking && (
            <div className={styles.stack}>
              <span>Sign as {signer.name}?</span>
              {/* eslint-disable-next-line @next/next/no-img-element -- the signer's own signature, from the server */}
              <img src={signer.signature} alt={`${signer.name}'s signature`} style={{ maxWidth: 320, background: "#fff", borderRadius: 8 }} />
              <button type="button" onClick={() => void sign()} disabled={busy} className={styles.primary}>
                {busy ? "Signing…" : `Sign as ${signer.name}`}
              </button>
              <button type="button" onClick={() => setAsking(false)} disabled={busy} className={styles.secondary}>
                Cancel
              </button>
              <Link href={props.signatureHref} className={styles.back} style={{ margin: 0 }}>
                Change my signature
              </Link>
            </div>
          )}
        </>
      )}
      <FixProblem problem={problem} />
      {props.send && <SendSignedCopy firmId={props.firmId} jobId={props.jobId} visitId={props.visitId} {...props.send} />}
      {props.sent === null && <span className={styles.muted}>The list of sent copies couldn&apos;t load. Reload to try again.</span>}
      {props.sent && props.sent.length > 0 && (
        <div className={styles.stack}>
          <span className={styles.muted}>Sent:</span>
          {props.sent.map((x) => (
            <span key={x.id}>
              {x.by}, <LocalTime iso={x.at} withDate /> ({x.how === "share_sheet" ? "share sheet" : "PDF downloaded, email opened"})
            </span>
          ))}
        </div>
      )}
      {props.signedCopies.length > 0 && (
        <div className={styles.stack}>
          <span className={styles.muted}>Signed copies (each as it was signed):</span>
          {props.signedCopies.map((c) => (
            <span key={c.id}>
              {c.by}, <LocalTime iso={c.signedAt} withDate />:{" "}
              <a href={c.href} download className={styles.back} style={{ margin: 0, display: "inline" }}>
                Word
              </a>
              {" · "}
              <a href={c.pdfHref} download className={styles.back} style={{ margin: 0, display: "inline" }}>
                PDF
              </a>
            </span>
          ))}
        </div>
      )}
    </section>
  );
}
