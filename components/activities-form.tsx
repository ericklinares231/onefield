"use client";
// Today's work in one work area: Prep work / Abatement / Final clearance (one
// or more), which sets the sampling minimums that apply. Starts from the last
// visit's answer ("Same as last visit"). A change is saved as a new answer.
// The parent keys this form by the saved answer's id, so after a save it
// starts again from the new answer (closed, showing it).
import { useRouter } from "next/navigation";

import { Flag } from "@/components/flag";
import { SaveStatus } from "@/components/save-status";
import styles from "@/components/ui.module.css";
import { ACTIVITY_KEYS, ACTIVITY_LABEL, type Activities, activitiesText } from "@/lib/checks/minimums";
import { useDraft } from "@/lib/db/use-draft";
import { useFieldSave } from "@/lib/db/use-field-save";
import { FixProblem, useProblem } from "@/components/fix-problem";

type Draft = { open: boolean; activityId: string; picked: Activities };
const NONE: Activities = { prep: false, abatement: false, clearance: false };

export function ActivitiesForm(props: { firmId: string; visitId: string; workArea: string; current: Activities | null; previous: Activities | null }) {
  const { firmId, visitId, workArea, current, previous } = props;
  const router = useRouter();
  const save = useFieldSave(firmId);
  const draft = useDraft<Draft>(`${visitId}:${workArea}:activities`, () => ({
    open: current === null,
    activityId: crypto.randomUUID(),
    picked: current ? { prep: current.prep, abatement: current.abatement, clearance: current.clearance } : NONE,
  }));
  const d = draft.value;
  const set = (p: Partial<Draft>) => draft.setValue((x) => ({ ...x, ...p }));
  const [problem, setProblem] = useProblem();

  async function submit(chosen: Activities) {
    setProblem(null);
    // Only the three answers: never another visit's id or time.
    const picked: Activities = { prep: chosen.prep, abatement: chosen.abatement, clearance: chosen.clearance };
    if (!picked.prep && !picked.abatement && !picked.clearance) return setProblem("Tap at least one: prep work, abatement or final clearance.");
    set({ picked });
    const ok = await save.run({ type: "set-activities", activityId: d.activityId, visitId, workArea, prep: picked.prep, abatement: picked.abatement, clearance: picked.clearance });
    if (ok) draft.clear();
    router.refresh();
  }

  const busy = save.state.status === "saving";
  const failed = save.state.status === "failed";

  if (!d.open && current) {
    return (
      <div className={styles.stack}>
        <span>
          Today&apos;s work: <strong>{activitiesText(current)}</strong>
        </span>
        <button type="button" onClick={() => set({ open: true, picked: { prep: current.prep, abatement: current.abatement, clearance: current.clearance } })} className={styles.secondary}>
          Change today&apos;s work
        </button>
      </div>
    );
  }

  return (
    <div className={styles.stack}>
      {draft.restored && <Flag kind="info">Your unsaved answer is back, as you left it.</Flag>}
      <span className={styles.label}>What work is happening in {workArea} today? Tap all that apply. The app uses it to check you took enough air samples.</span>
      {!current && previous && (
        <button type="button" onClick={() => void submit(previous)} disabled={busy || failed} className={styles.primary}>
          Same as last visit: {activitiesText(previous)}
        </button>
      )}
      <div className={styles.stack} role="group" aria-label={`Today's work in ${workArea}`}>
        {ACTIVITY_KEYS.map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={d.picked[k]}
            disabled={busy || failed}
            onClick={() => set({ picked: { ...d.picked, [k]: !d.picked[k] } })}
            className={styles.choice}
            style={{ textAlign: "left" }}
          >
            {ACTIVITY_LABEL[k]}
          </button>
        ))}
      </div>
      <FixProblem problem={problem} />
      {failed ? (
        <SaveStatus message={save.state.status === "failed" ? save.state.message : ""} onRetry={() => void submit(d.picked)} onEdit={save.reset} />
      ) : (
        <>
          <button type="button" onClick={() => void submit(d.picked)} disabled={busy} className={!current && previous ? styles.secondary : styles.primary}>
            {busy ? "Saving…" : "Save today's work"}
          </button>
          {current && !busy && (
            <button type="button" onClick={() => draft.clear()} className={styles.secondary}>
              Cancel
            </button>
          )}
        </>
      )}
    </div>
  );
}
