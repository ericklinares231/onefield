"use client";
// The first part of the pre-work inspection: is the crew licensed, and how
// many workers (IH, 2026-11-28). Both are required; nothing is pre-filled.

import { ChoiceButtons } from "@/components/choice-buttons";
import { Flag } from "@/components/flag";
import styles from "@/components/ui.module.css";
import { readWorkerCount } from "@/lib/checks/crew";

type Answer = { crewLicensed: boolean | null; workers: string };

export function CrewScreen(props: Answer & { id: string; onChange: (p: Partial<Answer>) => void; disabled: boolean }) {
  const { crewLicensed, workers, onChange, disabled } = props;
  const count = workers.trim() ? readWorkerCount(workers) : null;
  return (
    <section className={`${styles.card} ${styles.stack}`}>
      <span className={styles.label}>Is the crew licensed?</span>
      <ChoiceButtons
        fill
        label="Is the crew licensed?"
        options={[
          { value: true, text: "Yes" },
          { value: false, text: "No", warn: true },
        ]}
        value={crewLicensed}
        onChange={(v) => onChange({ crewLicensed: v })}
        disabled={disabled}
      />
      {crewLicensed === false && <Flag kind="review">Crew not licensed: flagged for the reviewer.</Flag>}
      <label htmlFor={props.id} className={styles.label}>
        Number of workers
      </label>
      <input
        id={props.id}
        value={workers}
        onChange={(e) => onChange({ workers: e.target.value })}
        disabled={disabled}
        inputMode="numeric"
        placeholder="e.g. 4"
        className={styles.input}
        style={{ width: 140 }}
      />
      {count && !count.ok && <Flag kind="fix">{count.problem}</Flag>}
    </section>
  );
}

/** What must be fixed before moving on, or null. */
export function crewProblem(a: Answer): string | null {
  if (a.crewLicensed === null) return "Answer whether the crew is licensed.";
  const count = readWorkerCount(a.workers);
  return count.ok ? null : count.problem;
}
