"use client";
// "Review and sign" for the final report (reviewers and admins): what blocks
// signing, the titles under the signer's name, then Sign with the saved
// signature (asks first: a signed report can't be taken back). Every signed
// copy downloads as it was signed. Techs see the status and the downloads.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Flag } from "@/components/flag";
import { FixProblem, useProblem } from "@/components/fix-problem";
import { LocalTime } from "@/components/local-time";
import f from "@/components/field.module.css";
import styles from "@/components/ui.module.css";
import { type RecordSend, SendSignedCopy } from "@/components/send-signed-copy";
import { SentList, type SentItem } from "@/components/sent-list";
import { saveTitles, signFinalReport } from "./sign-actions";

type Props = {
  firmId: string;
  jobId: string;
  version: number;
  hash: string;
  blockers: string[];
  isOffice: boolean;
  /** The newest signed copy and whether it matches the report as it is now. */
  latest: { signedAt: string; by: string } | null;
  current: boolean;
  signer: { name: string | null; titles: string[]; signature: string | null; hasSignature: boolean };
  signatureHref: string;
  /** "Your name", coming back to this report. */
  nameHref: string;
  signedCopies: { id: string; signedAt: string; by: string; wordHref: string }[];
  /** The signed copy that matches the report now, to send (office); null otherwise. */
  send: { record: RecordSend; pdfHref: string; subject: string } | null;
  /** When signed copies were sent, newest first (never to whom); null: couldn't load; undefined: not shown (techs). */
  sent: SentItem[] | null | undefined;
};

export function FinalSignPanel(p: Props) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [titles, setTitles] = useState(p.signer.titles.join("\n"));
  const [titlesMsg, setTitlesMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [problem, setProblem] = useProblem();

  async function sign() {
    setProblem(null);
    setBusy(true);
    try {
      const r = await signFinalReport(p.firmId, p.jobId, p.hash, p.version, -new Date().getTimezoneOffset());
      if (!r.ok) return setProblem(r.message);
      setAsking(false);
      router.refresh();
    } catch {
      setProblem("Not signed. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function keepTitles() {
    setTitlesMsg(null);
    try {
      const r = await saveTitles(p.firmId, p.jobId, titles);
      setTitlesMsg(r.ok ? { ok: true, text: "Saved." } : { ok: false, text: r.message });
      if (r.ok) router.refresh();
    } catch {
      setTitlesMsg({ ok: false, text: "Not saved, tap to retry." });
    }
  }

  const ready = !p.current && p.blockers.length === 0;
  return (
    <section id="sign" className={`${styles.card} ${styles.stack}`}>
      <h2 className={styles.h2}>Review and sign</h2>
      {p.latest && p.current && (
        <Flag kind="ok">
          Signed by {p.latest.by}, <LocalTime iso={p.latest.signedAt} withDate />. The download is the signed copy.
        </Flag>
      )}
      {p.latest && !p.current && (
        <Flag kind="review">
          Changed since {p.latest.by} signed it (<LocalTime iso={p.latest.signedAt} withDate />). Check it and sign again.
        </Flag>
      )}
      {!p.current && p.blockers.length > 0 && <p className={styles.muted}>Signing opens when nothing is listed at the top of this page.</p>}
      {p.isOffice && ready && (
        <>
          {!p.signer.name && (
            <>
              <Flag kind="fix">Add your full name first: it goes under your signature.</Flag>
              <Link href={p.nameHref} className={`${styles.primary} ${f.buttonLink}`}>
                Add my name
              </Link>
            </>
          )}
          <label htmlFor="titles" className={styles.label}>
            Your titles under your name (one per line, e.g. Senior Industrial Hygienist)
          </label>
          <textarea id="titles" rows={2} value={titles} onChange={(e) => setTitles(e.target.value)} className={styles.input} />
          <button type="button" className={styles.secondary} onClick={() => void keepTitles()}>
            Save my titles
          </button>
          {titlesMsg && (titlesMsg.ok ? <Flag kind="ok" role="status">{titlesMsg.text}</Flag> : <Flag kind="not-saved">{titlesMsg.text}</Flag>)}
          {p.signer.name && !p.signer.hasSignature && (
            <Link href={p.signatureHref} className={`${styles.primary} ${f.buttonLink}`}>
              Set up your signature
            </Link>
          )}
          {p.signer.name && p.signer.hasSignature && !asking && (
            <button type="button" onClick={() => setAsking(true)} className={styles.primary}>
              Sign the final report
            </button>
          )}
          {p.signer.name && p.signer.hasSignature && asking && (
            <div className={styles.stack}>
              <span>
                Sign as {p.signer.name}
                {p.signer.titles.length ? ` (${p.signer.titles.join(", ")})` : ""}? You&apos;ve read the whole report; a signed copy can&apos;t be taken back.
              </span>
              {p.signer.signature && (
                // eslint-disable-next-line @next/next/no-img-element -- the signer's own signature, from the server
                <img src={p.signer.signature} alt={`${p.signer.name}'s signature`} style={{ maxWidth: 320, background: "#fff", borderRadius: 8 }} />
              )}
              <button type="button" onClick={() => void sign()} disabled={busy} className={styles.primary}>
                {busy ? "Signing…" : `Sign as ${p.signer.name}`}
              </button>
              <button type="button" onClick={() => setAsking(false)} disabled={busy} className={styles.secondary}>
                Cancel
              </button>
            </div>
          )}
        </>
      )}
      <FixProblem problem={problem} />
      {p.send && <SendSignedCopy {...p.send} />}
      {p.sent !== undefined && <SentList sent={p.sent} />}
      {p.signedCopies.length > 0 && (
        <>
          <h3 className={styles.h2}>Signed copies</h3>
          <ul className={styles.list}>
            {p.signedCopies.map((c) => (
              <li key={c.id} className={styles.itemCard}>
                <span>
                  {c.by}, <LocalTime iso={c.signedAt} withDate />
                </span>
                <span>
                  <a href={c.wordHref}>Word</a> · <a href={`${c.wordHref}&format=pdf`}>PDF</a>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
