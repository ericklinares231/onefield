"use client";
// The IH changes one sampling minimum for a work area on site: which rule, the
// new number, today only or the rest of this job, and why. The reviewer sees
// every change. Kept on the phone until the server confirms.
import { useRouter } from "next/navigation";
import { useState } from "react";
import f from "@/components/field.module.css";
import { Flag } from "@/components/flag";
import { SaveStatus } from "@/components/save-status";
import styles from "@/components/ui.module.css";
import { readMinimum, type Rule, RULE_LABEL, RULES } from "@/lib/checks/minimums";
import { checkShortText } from "@/lib/checks/short-text";
import { useDraft } from "@/lib/db/use-draft";
import { useFieldSave } from "@/lib/db/use-field-save";
import { FixProblem } from "@/components/fix-problem";

type Draft = { open: boolean; changeId: string; rule: Rule | null; minimum: string; appliesTo: "today" | "job" | null; reason: string };

export function ChangeMinimumForm(props: { firmId: string; visitId: string; workArea: string; rules: Rule[] }) {
  const { firmId, visitId, workArea } = props;
  const rules = props.rules.length > 0 ? props.rules : [...RULES];
  const router = useRouter();
  const save = useFieldSave(firmId);
  const draft = useDraft<Draft>(`${visitId}:${workArea}:minimum`, () => ({
    open: false,
    changeId: crypto.randomUUID(),
    rule: rules.length === 1 ? rules[0] : null,
    minimum: "",
    appliesTo: null,
    reason: "",
  }));
  const d = draft.value;
  const set = (p: Partial<Draft>) => draft.setValue((x) => ({ ...x, ...p }));
  // A rule kept in the draft that no longer applies to today's work is not chosen.
  const rule = d.rule && rules.includes(d.rule) ? d.rule : rules.length === 1 ? rules[0] : null;
  const [problem, setProblem] = useState<string | null>(null);

  async function submit() {
    setProblem(null);
    if (!rule) return setProblem("Tap which minimum changes.");
    const m = readMinimum(d.minimum);
    if (!m.ok) return setProblem(m.problem);
    if (rule === "clearance" && m.minimum < 1) return setProblem("A final clearance needs at least 1 sample.");
    if (!d.appliesTo) return setProblem("Tap today only or the rest of this job.");
    const why = checkShortText(d.reason, "why the minimum changes", 500);
    if (!why.ok) return setProblem(why.problem);
    const ok = await save.run({ type: "change-minimum", changeId: d.changeId, visitId, workArea, rule, minimum: d.minimum, appliesTo: d.appliesTo, reason: d.reason });
    if (ok) {
      draft.clear();
      router.refresh();
    }
  }

  if (!d.open) {
    return (
      <button type="button" onClick={() => set({ open: true })} className={styles.secondary}>
        Change a minimum
      </button>
    );
  }

  const busy = save.state.status === "saving";
  const failed = save.state.status === "failed";
  const off = busy || failed;
  return (
    <div className={styles.stack}>
      {draft.restored && <Flag kind="info">Your unsaved change is back, as you left it.</Flag>}
      <span className={styles.label}>Which minimum?</span>
      <div className={styles.stack} role="group" aria-label="Which minimum">
        {rules.map((r) => (
          <button key={r} type="button" aria-pressed={rule === r} disabled={off} onClick={() => set({ rule: r })} className={styles.choice} style={{ textAlign: "left" }}>
            {RULE_LABEL[r]}
          </button>
        ))}
      </div>
      <label htmlFor={`min-${workArea}`} className={styles.label}>
        Samples needed
      </label>
      <input id={`min-${workArea}`} value={d.minimum} onChange={(e) => set({ minimum: e.target.value })} inputMode="numeric" placeholder="e.g. 3" disabled={off} className={styles.input} />
      <span className={styles.label}>For</span>
      <div className={f.pair} role="group" aria-label="For">
        <button type="button" aria-pressed={d.appliesTo === "today"} disabled={off} onClick={() => set({ appliesTo: "today" })} className={styles.choice}>
          Today only
        </button>
        <button type="button" aria-pressed={d.appliesTo === "job"} disabled={off} onClick={() => set({ appliesTo: "job" })} className={styles.choice}>
          Rest of this job
        </button>
      </div>
      <label htmlFor={`why-min-${workArea}`} className={styles.label}>
        Why?
      </label>
      <input id={`why-min-${workArea}`} value={d.reason} onChange={(e) => set({ reason: e.target.value })} maxLength={500} placeholder="e.g. Small glovebag area, IH's call" disabled={off} className={styles.input} />
      <p className={styles.muted}>The reviewer sees this change and your reason.</p>
      {problem && <FixProblem>{problem}</FixProblem>}
      {failed ? (
        <SaveStatus message={save.state.status === "failed" ? save.state.message : ""} onRetry={() => void submit()} onEdit={save.reset} />
      ) : (
        <>
          <button type="button" onClick={() => void submit()} disabled={busy} className={styles.primary}>
            {busy ? "Saving…" : "Save change"}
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
