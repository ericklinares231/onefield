"use client";
// Start a sample, worker step (personal and excursion samples): pick a worker
// already on the job (by initials and number), or New worker: full name and
// the last 4 digits of their SSN (never the full number; checked on the
// server and saved encrypted).
import styles from "@/components/ui.module.css";
import { workerLabel } from "@/lib/checks/worker";
import type { WorkerPick } from "@/lib/db/field-save-types";
import type { JobWorker } from "@/lib/db/workers";

export function WorkerStep(props: {
  workers: JobWorker[];
  worker: WorkerPick | null;
  onPick: (workerId: string) => void;
  onType: (p: Partial<{ name: string; last4: string }>) => void;
}) {
  const { workers, worker } = props;
  return (
    <section className={`${styles.card} ${styles.stack}`}>
      <span className={styles.label}>Which worker is this sample on?</span>
      {workers.length > 0 && (
        <div className={styles.stack} role="group" aria-label="Worker">
          {workers.map((w) => (
            <button
              key={w.id}
              type="button"
              aria-pressed={worker?.kind === "existing" && worker.workerId === w.id}
              onClick={() => props.onPick(w.id)}
              className={styles.choice}
              style={{ textAlign: "left" }}
            >
              {workerLabel(w)}
            </button>
          ))}
        </div>
      )}
      <button type="button" aria-pressed={worker?.kind === "new"} onClick={() => props.onType({})} className={styles.choice} style={{ textAlign: "left" }}>
        New worker
      </button>
      {worker?.kind === "new" && (
        <>
          <label htmlFor="wname" className={styles.label}>
            Worker&apos;s full name
          </label>
          <input id="wname" value={worker.name} onChange={(e) => props.onType({ name: e.target.value })} autoComplete="off" maxLength={100} className={styles.input} />
          <label htmlFor="wlast4" className={styles.label}>
            Last 4 digits of their SSN (never the full number)
          </label>
          <input id="wlast4" value={worker.last4} onChange={(e) => props.onType({ last4: e.target.value })} inputMode="numeric" autoComplete="off" className={styles.input} />
          <p className={styles.muted}>Saved encrypted. After saving, only initials show on field screens; your reviewer and admin can see the name.</p>
        </>
      )}
    </section>
  );
}
