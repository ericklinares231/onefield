"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import styles from "@/components/ui.module.css";
import { useFieldSave } from "@/lib/db/use-field-save";
import { EnteredLaterFields, enteredLaterFrom, NOT_LATER } from "./entered-later-fields";
import { SaveStatus } from "./save-status";

/** Add a line to the visit log, now or "this happened earlier" with a reason. */
export function NoteForm({ firmId, visitId }: { firmId: string; visitId: string }) {
  const router = useRouter();
  const save = useFieldSave(firmId);
  const [body, setBody] = useState("");
  const [later, setLater] = useState(NOT_LATER);
  const [problem, setProblem] = useState<string | null>(null);

  async function add() {
    setProblem(null);
    if (!body.trim()) return setProblem("Type something to add to the log.");
    const enteredLater = enteredLaterFrom(later, "Enter the time it happened.", "Say why it's being added later.");
    if (enteredLater && "problem" in enteredLater) return setProblem(enteredLater.problem);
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
    setLater(NOT_LATER);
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
      <EnteredLaterFields
        id="note"
        value={later}
        onChange={setLater}
        disabled={busy || failed}
        checkboxLabel="This happened earlier"
        timeLabel="Time it happened"
        reasonPlaceholder="e.g. No signal in the basement"
      />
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
