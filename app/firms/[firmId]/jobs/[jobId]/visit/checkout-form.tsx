"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import styles from "@/components/ui.module.css";
import { typedTimeToIso, useFieldSave } from "@/lib/db/use-field-save";
import { SaveStatus } from "./save-status";

/** Check out now, or "I left earlier" with the time and a reason. */
export function CheckOutForm({ firmId, jobId, visitId }: { firmId: string; jobId: string; visitId: string }) {
  const router = useRouter();
  const save = useFieldSave(firmId);
  const [open, setOpen] = useState(false);
  const [earlier, setEarlier] = useState(false);
  const [time, setTime] = useState("");
  const [reason, setReason] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  const done = () => router.push(`/firms/${firmId}/jobs/${jobId}?msg=checked-out`);

  async function checkOut() {
    setProblem(null);
    let enteredLater = null;
    if (earlier) {
      const at = typedTimeToIso(time);
      if (!at) return setProblem("Enter the time you left.");
      if (!reason.trim()) return setProblem("Say why the time is entered later.");
      enteredLater = { at, reason };
    }
    if (await save.run({ type: "check-out", visitId, tappedAt: new Date().toISOString(), enteredLater })) done();
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={styles.secondary} style={{ minHeight: 48 }}>
        Check out…
      </button>
    );
  }

  const busy = save.state.status === "saving";
  const failed = save.state.status === "failed";

  return (
    <section className={`${styles.card} ${styles.stack}`}>
      <h2 className={styles.h2}>Check out</h2>
      <p className={styles.muted}>Once you check out, this visit can&apos;t take new log entries.</p>
      <label className={styles.inline}>
        <input type="checkbox" checked={earlier} onChange={(e) => setEarlier(e.target.checked)} disabled={busy || failed} />
        I already left and forgot to check out
      </label>
      {earlier && (
        <div className={styles.grid2}>
          <div className={styles.field}>
            <label htmlFor="outTime" className={styles.label}>
              Time you left
            </label>
            <input id="outTime" type="time" value={time} onChange={(e) => setTime(e.target.value)} disabled={busy || failed} className={styles.input} />
          </div>
          <div className={styles.field}>
            <label htmlFor="outReason" className={styles.label}>
              Why it&apos;s entered later
            </label>
            <input id="outReason" value={reason} onChange={(e) => setReason(e.target.value)} disabled={busy || failed} placeholder="e.g. Forgot to tap Check out" className={styles.input} />
          </div>
        </div>
      )}
      {problem && <p className={styles.flagWarn}>{problem}</p>}
      {save.state.status === "failed" ? (
        <SaveStatus message={save.state.message} onRetry={() => void save.retry().then((ok) => ok && done())} onEdit={save.reset} />
      ) : (
        <div className={styles.controls}>
          <button type="button" onClick={checkOut} disabled={busy} className={styles.primary}>
            {busy ? "Saving…" : earlier ? "Save check-out time" : "Check out now"}
          </button>
          <button type="button" onClick={() => setOpen(false)} disabled={busy} className={styles.secondary}>
            Cancel
          </button>
        </div>
      )}
    </section>
  );
}
