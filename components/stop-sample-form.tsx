"use client";
// Stop a running sample: the post-sample flow, then Stop pump (the tap is the
// stop time), or the time it stopped with a reason. Kept on the phone until saved.
import { useRouter } from "next/navigation";

import { Flag } from "@/components/flag";
import { LocalTime } from "@/components/local-time";
import { timeOf } from "@/lib/db/outbox";
import { useWaitingList } from "@/lib/db/outbox-store";
import styles from "@/components/ui.module.css";
import { readFlow } from "@/lib/checks/samples";
import { useDraft } from "@/lib/db/use-draft";
import { useFieldSave } from "@/lib/db/use-field-save";
import { EnteredLaterFields, enteredLaterFrom, type LaterState, NOT_LATER } from "@/components/entered-later-fields";
import { SaveStatus } from "@/components/save-status";
import { FixProblem, useProblem } from "@/components/fix-problem";

/** tappedAt: the first Stop pump tap; every retry sends this same time. */
type Draft = { open: boolean; flow: string; later: LaterState; tappedAt: string | null };

/** afterCheckout: the visit is closed, so the stop time is always entered later with a reason. */
export function StopSampleForm(props: { firmId: string; visitId: string; sampleId: string; code: string; afterCheckout?: boolean }) {
  const { firmId, visitId, sampleId, code, afterCheckout = false } = props;
  const router = useRouter();
  const save = useFieldSave(firmId);
  const draft = useDraft<Draft>(`${sampleId}:stop`, () => ({ open: false, flow: "", later: afterCheckout ? { ...NOT_LATER, earlier: true } : NOT_LATER, tappedAt: null }));
  const { open, flow, later } = draft.value;
  const set = (p: Partial<Draft>) => draft.setValue((d) => ({ ...d, ...p }));
  const [problem, setProblem] = useProblem();
  // A Stop pump kept on this phone with no signal (offline step A): shown, not the button.
  const waitingStop = useWaitingList().find((w) => w.key === `stop-sample:${sampleId}` && w.refused === null);

  async function stop() {
    setProblem(null);
    const f = readFlow(flow);
    if (!f.ok) return setProblem(f.problem);
    const enteredLater = enteredLaterFrom(later, "Enter the time the pump stopped.", "Say why the stop time is entered later.");
    if (enteredLater && "problem" in enteredLater) return setProblem(enteredLater.problem);
    // The tap is the stop time: kept, so a retry after a failed save doesn't move it.
    const tappedAt = draft.value.tappedAt ?? new Date().toISOString();
    if (!draft.value.tappedAt) set({ tappedAt });
    const ok = await save.run({ type: "stop-sample", sampleId, visitId, flowPost: flow, tappedAt, enteredLater });
    if (ok) draft.clear();
    if (ok === "saved") router.refresh();
  }

  if (waitingStop) {
    return (
      <Flag kind="waiting" role="status">
        Pump {code} stopped at <LocalTime iso={timeOf(waitingStop.request)} />: kept on this phone, not saved yet. It&apos;s sent by itself when
        signal comes back.
      </Flag>
    );
  }

  if (!open) {
    return (
      <button type="button" onClick={() => set({ open: true })} className={styles.primary} style={{ width: "100%" }}>
        Stop pump · {code}
      </button>
    );
  }

  const busy = save.state.status === "saving";
  const failed = save.state.status === "failed";
  return (
    <div className={styles.stack}>
      {draft.restored && <Flag kind="info">Back where you left off.</Flag>}
      {afterCheckout && <Flag kind="info">Enter when the pump stopped, and why it&apos;s late.</Flag>}
      <label htmlFor={`post-${sampleId}`} className={styles.label}>
        Pump flow now (LPM, post-sample check)
      </label>
      <input
        id={`post-${sampleId}`}
        value={flow}
        onChange={(e) => set({ flow: e.target.value })}
        disabled={busy || failed}
        inputMode="decimal"
        placeholder="e.g. 12.0"
        className={styles.input}
      />
      <EnteredLaterFields
        id={`stop-${sampleId}`}
        value={later}
        onChange={(v) => set({ later: afterCheckout ? { ...v, earlier: true } : v })}
        disabled={busy || failed}
        checkboxLabel="The pump stopped earlier"
        timeLabel="Time the pump stopped"
        reasonPlaceholder="e.g. Forgot to tap Stop"
      />
      <FixProblem problem={problem} />
      {failed ? (
        <SaveStatus message={save.state.status === "failed" ? save.state.message : null} onRetry={() => void stop()} onEdit={save.reset} />
      ) : (
        <>
          <button type="button" onClick={() => void stop()} disabled={busy} className={styles.primary}>
            {busy ? "Saving…" : later.earlier ? "Save stop time" : "Stop pump now"}
          </button>
          <button type="button" onClick={() => set({ open: false })} disabled={busy} className={styles.secondary}>
            Cancel
          </button>
        </>
      )}
    </div>
  );
}
