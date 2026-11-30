"use client";
// Start a sample, last step: what's about to be saved (type, worker, where,
// flow), a flag if no calibration was recorded, and "the pump started earlier"
// with a time and a reason.
import { EnteredLaterFields, type LaterState } from "@/components/entered-later-fields";
import { Flag } from "@/components/flag";
import styles from "@/components/ui.module.css";

export function StartSummary(props: {
  typeLine: string;
  workerLine: string | null;
  place: string;
  flow: string | null;
  calibrated: boolean;
  later: LaterState;
  onLater: (v: LaterState) => void;
  disabled: boolean;
}) {
  const pumped = props.flow !== null;
  return (
    <section className={`${styles.card} ${styles.stack}`}>
      <p style={{ margin: 0 }}>
        {props.typeLine}
        {props.workerLine && (
          <>
            <br />
            {props.workerLine}
          </>
        )}
        <br />
        {props.place}
        {pumped && (
          <>
            <br />
            {props.flow} LPM
          </>
        )}
      </p>
      {pumped && !props.calibrated && <Flag kind="review">No pump calibration recorded. The reviewer will see this.</Flag>}
      {pumped && (
        <EnteredLaterFields
          id="start"
          value={props.later}
          onChange={props.onLater}
          disabled={props.disabled}
          checkboxLabel="The pump started earlier"
          timeLabel="Time the pump started"
          reasonPlaceholder="e.g. No signal in the basement"
        />
      )}
      <p className={styles.muted}>The sample ID is given when it&apos;s saved.</p>
    </section>
  );
}
