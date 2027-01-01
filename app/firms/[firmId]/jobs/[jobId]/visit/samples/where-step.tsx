"use client";
// Start a sample, the "where" step: the work area (picked from today's, or typed
// when there's no morning setup) and where in it the sample is.
import styles from "@/components/ui.module.css";

type Props = { workAreas: string[]; workArea: string; location: string; onWorkArea: (w: string) => void; onLocation: (v: string) => void };

export function WhereStep({ workAreas, workArea, location, onWorkArea, onLocation }: Props) {
  return (
    <section className={`${styles.card} ${styles.stack}`}>
      <span className={styles.label}>Work area</span>
      {workAreas.length > 0 && (
        <div className={styles.stack} role="group" aria-label="Work area">
          {workAreas.map((w) => (
            <button key={w} type="button" aria-pressed={workArea === w} onClick={() => onWorkArea(w)} className={styles.choice} style={{ textAlign: "left" }}>
              {w}
            </button>
          ))}
        </div>
      )}
      {workAreas.length === 0 && (
        <input aria-label="Work area" value={workArea} onChange={(e) => onWorkArea(e.target.value)} maxLength={200} placeholder="e.g. Basement bedroom" className={styles.input} />
      )}
      <label htmlFor="loc" className={styles.label}>
        Where is the sample?
      </label>
      <input id="loc" value={location} onChange={(e) => onLocation(e.target.value)} maxLength={200} placeholder="e.g. Decon entrance" className={styles.input} />
    </section>
  );
}
