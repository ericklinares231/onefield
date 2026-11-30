"use client";
// Start a sample, pump step: the pump flow as read, and "Calibrated now" (the
// tap is the calibration time).
import { Flag } from "@/components/flag";
import { LocalTime } from "@/components/local-time";
import styles from "@/components/ui.module.css";

export function PumpStep(props: { flow: string; calibratedAt: string | null; onFlow: (v: string) => void; onCalibrated: (at: string) => void }) {
  return (
    <section className={`${styles.card} ${styles.stack}`}>
      <label htmlFor="flow" className={styles.label}>
        Pump flow (LPM)
      </label>
      <input id="flow" value={props.flow} onChange={(e) => props.onFlow(e.target.value)} inputMode="decimal" placeholder="e.g. 12.0" className={styles.input} />
      {props.calibratedAt ? (
        <Flag kind="ok">
          Calibrated at <LocalTime iso={props.calibratedAt} />.
        </Flag>
      ) : (
        <button type="button" onClick={() => props.onCalibrated(new Date().toISOString())} className={styles.secondary}>
          Calibrated now
        </button>
      )}
    </section>
  );
}
