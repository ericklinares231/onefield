"use client";
// Enter a PCM fiber count for one sample: fibers (whole or half) and fields
// counted (100 unless changed). A recount is a new count with a reason; the
// first count is kept. Kept on the phone until the server confirms.
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Flag } from "@/components/flag";
import { SaveStatus } from "@/components/save-status";
import styles from "@/components/ui.module.css";
import { DEFAULT_FIELDS, readFibers, readFields } from "@/lib/checks/counts";
import { checkShortText } from "@/lib/checks/short-text";
import { useDraft } from "@/lib/db/use-draft";
import { useFieldSave } from "@/lib/db/use-field-save";
import { FixProblem } from "@/components/fix-problem";

type Draft = { open: boolean; countId: string; fibers: string; fields: string; reason: string };

/** countIds: the sample's saved counts. With one already, it's a recount and a reason is asked for. */
export function CountSampleForm(props: { firmId: string; visitId: string; sampleId: string; code: string; countIds: string[] }) {
  const { firmId, visitId, sampleId, code, countIds } = props;
  const recount = countIds.length > 0;
  const router = useRouter();
  const save = useFieldSave(firmId);
  const draft = useDraft<Draft>(`${sampleId}:count`, () => ({ open: false, countId: crypto.randomUUID(), fibers: "", fields: DEFAULT_FIELDS, reason: "" }));
  const d = draft.value;
  const set = (p: Partial<Draft>) => draft.setValue((x) => ({ ...x, ...p }));
  const [problem, setProblem] = useState<string | null>(null);
  // A draft whose count is already saved (the reply was lost before the page
  // reloaded) isn't unsaved: start a fresh form.
  const alreadySaved = countIds.includes(d.countId);
  const { clear } = draft;
  useEffect(() => {
    if (alreadySaved) clear();
  }, [alreadySaved, clear]);

  async function submit() {
    setProblem(null);
    const fibers = readFibers(d.fibers);
    if (!fibers.ok) return setProblem(fibers.problem);
    const fields = readFields(d.fields);
    if (!fields.ok) return setProblem(fields.problem);
    if (recount) {
      const why = checkShortText(d.reason, "why it's counted again", 500);
      if (!why.ok) return setProblem(why.problem);
    }
    const ok = await save.run({
      type: "count-sample",
      countId: d.countId,
      sampleId,
      visitId,
      fibers: d.fibers,
      fields: d.fields,
      recountReason: recount ? d.reason : null,
    });
    if (ok) draft.clear();
    // On failure too: someone else may have counted it meanwhile, so the form
    // must now ask for a recount reason.
    router.refresh();
  }

  if (!d.open) {
    return (
      <button type="button" onClick={() => set({ open: true })} className={recount ? styles.secondary : styles.primary} style={{ width: "100%" }}>
        {recount ? `Count again · ${code}` : `Enter count · ${code}`}
      </button>
    );
  }

  const busy = save.state.status === "saving";
  const failed = save.state.status === "failed";
  return (
    <div className={styles.stack}>
      {draft.restored && <Flag kind="info">Your unsaved count is back, as you left it.</Flag>}
      {recount && <Flag kind="info">The first count is kept. The reviewer sees both, and the newest is used.</Flag>}
      <label htmlFor={`fibers-${sampleId}`} className={styles.label}>
        Fibers counted
      </label>
      <input id={`fibers-${sampleId}`} value={d.fibers} onChange={(e) => set({ fibers: e.target.value })} inputMode="decimal" placeholder="e.g. 8.5" disabled={busy || failed} className={styles.input} />
      <label htmlFor={`fields-${sampleId}`} className={styles.label}>
        Fields counted
      </label>
      <input id={`fields-${sampleId}`} value={d.fields} onChange={(e) => set({ fields: e.target.value })} inputMode="numeric" disabled={busy || failed} className={styles.input} />
      {recount && (
        <>
          <label htmlFor={`why-${sampleId}`} className={styles.label}>
            Why is it counted again?
          </label>
          <input id={`why-${sampleId}`} value={d.reason} onChange={(e) => set({ reason: e.target.value })} maxLength={500} placeholder="e.g. Second analyst check" disabled={busy || failed} className={styles.input} />
        </>
      )}
      {problem && <FixProblem>{problem}</FixProblem>}
      {failed ? (
        <SaveStatus message={save.state.status === "failed" ? save.state.message : ""} onRetry={() => void submit()} onEdit={save.reset} />
      ) : (
        <>
          <button type="button" onClick={() => void submit()} disabled={busy} className={styles.primary}>
            {busy ? "Saving…" : "Save count"}
          </button>
          {!busy && (
            <button type="button" onClick={() => draft.clear()} className={styles.secondary}>
              Cancel
            </button>
          )}
        </>
      )}
    </div>
  );
}
