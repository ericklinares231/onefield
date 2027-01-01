"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Flag } from "@/components/flag";
import styles from "@/components/ui.module.css";
import { useDraft } from "@/lib/db/use-draft";
import { useFieldSave } from "@/lib/db/use-field-save";
import { EnteredLaterFields, enteredLaterFrom, type LaterState, NOT_LATER } from "@/components/entered-later-fields";
import { SavedNote, SaveStatus, WaitingNote } from "@/components/save-status";
import { FixProblem, useProblem } from "@/components/fix-problem";
import { SpeakButton } from "@/components/speak-button";
import { addHeard, stillSpoken } from "@/lib/checks/spoken-text";

/** spokenPhrases: what Speak added, exactly as heard (the note is "Spoken" while any is still in it). */
type NoteDraft = { lineId: string; body: string; later: LaterState; spokenPhrases?: string[] };

/** Add a line to the visit log, now or "this happened earlier" with a reason. Kept on the phone until saved. */
/** `quiet`: plain button, when another action (morning setup) is the main one on the screen. */
export function NoteForm({ firmId, visitId, quiet = false }: { firmId: string; visitId: string; quiet?: boolean }) {
  const router = useRouter();
  const save = useFieldSave(firmId);
  // The line's id is kept with the draft, so a retry after a reload can't save it twice.
  const draft = useDraft<NoteDraft>(`${visitId}:note`, () => ({ lineId: crypto.randomUUID(), body: "", later: NOT_LATER }));
  const { body, later } = draft.value;
  // A draft kept from before Speak existed has no phrases: it was typed.
  const spoken = stillSpoken(draft.value.spokenPhrases ?? [], body);
  const [listening, setListening] = useState(false);
  const set = (patch: Partial<NoteDraft>) => draft.setValue((d) => ({ ...d, ...patch }));
  const [problem, setProblem] = useProblem();

  async function add() {
    setProblem(null);
    if (listening) return setProblem("Tap \"Listening… tap to stop\" first, then read the words before adding them.");
    if (!body.trim()) return setProblem("Type something to add to the log.");
    const enteredLater = enteredLaterFrom(later, "Enter the time it happened.", "Say why it's being added later.");
    if (enteredLater && "problem" in enteredLater) return setProblem(enteredLater.problem);
    const ok = await save.run({
      type: "add-note",
      lineId: draft.value.lineId,
      visitId,
      tappedAt: new Date().toISOString(),
      body,
      enteredLater,
      spoken,
    });
    if (ok) cleared(ok);
  }

  // Cleared once the server has confirmed the save, or once it's kept in "Waiting to send".
  function cleared(how: "saved" | "waiting") {
    draft.clear();
    if (how === "saved") router.refresh();
  }

  const busy = save.state.status === "saving";
  const failed = save.state.status === "failed";

  return (
    <section className={`${styles.card} ${styles.stack}`}>
      <h2 className={styles.h2}>Add to the log</h2>
      {draft.restored && <Flag kind="info">Back where you left off.</Flag>}
      <label htmlFor="note" className={styles.srOnly}>
        What happened
      </label>
      <textarea
        id="note"
        value={body}
        onChange={(e) => set({ body: e.target.value })}
        rows={3}
        disabled={busy || failed}
        placeholder="e.g. Met the abatement supervisor to go over today's scope."
        className={styles.input}
        style={{ minHeight: 110, paddingTop: 10 }}
      />
      <SpeakButton
        disabled={busy || failed}
        onListening={setListening}
        onHeard={(words) => draft.setValue((d) => ({ ...d, body: addHeard(d.body, words), spokenPhrases: [...(d.spokenPhrases ?? []), words.trim()] }))}
      />
      <EnteredLaterFields
        id="note"
        value={later}
        onChange={(v) => set({ later: v })}
        disabled={busy || failed}
        checkboxLabel="This happened earlier"
        timeLabel="Time it happened"
        reasonPlaceholder="e.g. No signal in the basement"
      />
      <FixProblem problem={problem} />
      {save.state.status === "failed" ? (
        <SaveStatus
          message={save.state.message}
          onRetry={() => void save.retry().then((ok) => ok && cleared(ok))}
          onEdit={save.reset}
        />
      ) : (
        <button type="button" onClick={add} disabled={busy} className={quiet ? styles.secondary : styles.primary}>
          {busy ? "Saving…" : "Add to log"}
        </button>
      )}
      {!body && <SavedNote at={save.savedAt} what="Log entry" />}
      {!body && <WaitingNote request={save.state.status === "waiting" ? save.state.request : null} what="Log entry" />}
    </section>
  );
}
