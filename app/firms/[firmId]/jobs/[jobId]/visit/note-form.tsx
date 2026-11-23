"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import styles from "@/components/ui.module.css";
import { typedTimeToIso, useFieldSave } from "@/lib/db/use-field-save";
import { SaveStatus } from "./save-status";

/** Add a line to the visit log, now or "this happened earlier" with a reason. */
export function NoteForm({ firmId, visitId }: { firmId: string; visitId: string }) {
  const router = useRouter();
  const save = useFieldSave(firmId);
  const [body, setBody] = useState("");
  const [earlier, setEarlier] = useState(false);
  const [time, setTime] = useState("");
  const [reason, setReason] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  async function add() {
    setProblem(null);
    if (!body.trim()) return setProblem("Type something to add to the log.");
    let enteredLater = null;
    if (earlier) {
      const at = typedTimeToIso(time);
      if (!at) return setProblem("Enter the time it happened.");
      if (!reason.trim()) return setProblem("Say why it's being added later.");
      enteredLater = { at, reason };
    }
    const ok = await save.run({
      type: "add-note",
      lineId: crypto.randomUUID(),
      visitId,
      tappedAt: new Date().toISOString(),
      body,
      enteredLater,
    });
    if (ok) cleared();
  }

  // Only cleared once the server has confirmed the save.
  function cleared() {
    setBody("");
    setEarlier(false);
    setTime("");
    setReason("");
    router.refresh();
  }

  const busy = save.state.status === "saving";
  const failed = save.state.status === "failed";

  return (
    <section className={`${styles.card} ${styles.stack}`}>
      <h2 className={styles.h2}>Add to the log</h2>
      <label htmlFor="note" className={styles.srOnly}>
        What happened
      </label>
      <textarea
        id="note"
        value={body}
        onChange={(e) => setBody(e.target.value)}
        rows={3}
        disabled={busy || failed}
        placeholder="e.g. Met the abatement supervisor to go over today's scope."
        className={styles.input}
        style={{ minHeight: 90, paddingTop: 10 }}
      />
      <label className={styles.inline}>
        <input type="checkbox" checked={earlier} onChange={(e) => setEarlier(e.target.checked)} disabled={busy || failed} />
        This happened earlier
      </label>
      {earlier && (
        <div className={styles.grid2}>
          <div className={styles.field}>
            <label htmlFor="noteTime" className={styles.label}>
              Time it happened
            </label>
            <input id="noteTime" type="time" value={time} onChange={(e) => setTime(e.target.value)} disabled={busy || failed} className={styles.input} />
          </div>
          <div className={styles.field}>
            <label htmlFor="noteReason" className={styles.label}>
              Why it&apos;s added later
            </label>
            <input id="noteReason" value={reason} onChange={(e) => setReason(e.target.value)} disabled={busy || failed} placeholder="e.g. No signal in the basement" className={styles.input} />
          </div>
        </div>
      )}
      {problem && <p className={styles.flagWarn}>{problem}</p>}
      {save.state.status === "failed" ? (
        <SaveStatus
          message={save.state.message}
          onRetry={() => void save.retry().then((ok) => ok && cleared())}
          onEdit={save.reset}
        />
      ) : (
        <button type="button" onClick={add} disabled={busy} className={styles.primary}>
          {busy ? "Saving…" : "Add to log"}
        </button>
      )}
    </section>
  );
}
