"use client";
// Visits that keep the report from being made (open, unsigned, changed since
// signing) and visits left out of it. The office can leave a visit out with a
// reason, or put it back; the visit itself never changes and every decision is kept.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Flag } from "@/components/flag";
import { LocalTime } from "@/components/local-time";
import styles from "@/components/ui.module.css";
import type { SourceVisit } from "@/lib/db/final-reports";
import { decideVisit } from "./actions";

export function VisitChoices({ firmId, jobId, notes, isOffice }: { firmId: string; jobId: string; notes: SourceVisit[]; isOffice: boolean }) {
  if (notes.length === 0) return null;
  return (
    <section className={`${styles.card} ${styles.stack}`}>
      <h2 className={styles.h2}>Visits</h2>
      <ul className={styles.list}>
        {notes.map((n) => (
          <VisitChoice key={n.visitId} firmId={firmId} jobId={jobId} note={n} isOffice={isOffice} />
        ))}
      </ul>
    </section>
  );
}

function VisitChoice({ firmId, jobId, note: n, isOffice }: { firmId: string; jobId: string; note: SourceVisit; isOffice: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const out = n.exclusion?.excluded === true;

  async function decide() {
    setBusy(true);
    setMsg(null);
    try {
      const r = await decideVisit(firmId, jobId, n.visitId, !out, reason);
      if (r.ok) {
        setOpen(false);
        setReason("");
        router.refresh();
      } else setMsg(r.message);
    } catch {
      setMsg("Not saved, tap to retry. Check the connection.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className={`${styles.itemCard} ${styles.stack}`}>
      <Link href={`/firms/${firmId}/jobs/${jobId}/visits/${n.visitId}`}>
        Visit of {n.when} ({n.who})
      </Link>
      {out && n.exclusion ? (
        <span>
          Left out of the report by {n.exclusion.by}, <LocalTime iso={n.exclusion.at} withDate />: &quot;{n.exclusion.reason}&quot;
        </span>
      ) : (
        <span>{n.problem}</span>
      )}
      {isOffice && !open && (
        <button type="button" className={styles.secondary} onClick={() => setOpen(true)}>
          {out ? "Put it back in the report" : "Leave this visit out of the report"}
        </button>
      )}
      {open && (
        <>
          <label htmlFor={`why-${n.visitId}`} className={styles.label}>
            Why? {out ? "" : "(e.g. Trip cancelled, no work done.) The visit itself stays as recorded."}
          </label>
          <input id={`why-${n.visitId}`} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} className={styles.input} />
          <button type="button" className={styles.primary} disabled={busy || reason.trim().length < 3} onClick={decide}>
            {busy ? "Saving…" : out ? "Put it back" : "Leave it out"}
          </button>
          <button type="button" className={styles.secondary} disabled={busy} onClick={() => setOpen(false)}>
            Cancel
          </button>
        </>
      )}
      {msg && <Flag kind="not-saved">{msg}</Flag>}
    </li>
  );
}
