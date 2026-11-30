// The last part of the pre-work inspection: what's about to be saved (crew,
// checklist, manometer), shown before work is authorized.

import { Flag } from "@/components/flag";
import styles from "@/components/ui.module.css";
import { crewText, readWorkerCount } from "@/lib/checks/crew";
import { formatReading, type PressureResult } from "@/lib/checks/pressure";

export function InspectionReviewCard(props: {
  workArea: string;
  crewLicensed: boolean | null;
  workers: string;
  tapped: number;
  shown: number;
  anyProblem: boolean;
  pressure: PressureResult | null;
  noManometer: boolean;
}) {
  const { pressure } = props;
  const count = readWorkerCount(props.workers);
  const crew = props.crewLicensed !== null && count.ok ? crewText({ licensed: props.crewLicensed, workers: count.workers }) : null;
  return (
    <section className={`${styles.card} ${styles.stack}`}>
      <h2 className={styles.h2}>Pre-work inspection · {props.workArea}</h2>
      {crew && (props.crewLicensed ? <span>{crew}</span> : <Flag kind="review">{crew} Flagged for the reviewer.</Flag>)}
      <span>
        Checklist: {props.tapped} of {props.shown} tapped
        {props.anyProblem ? " · problems flagged" : ""}
      </span>
      {pressure && pressure.status !== "no-manometer" ? (
        <Flag kind={pressure.status === "pass" ? "ok" : "review"}>
          Manometer {formatReading(pressure.reading)}: {pressure.status === "pass" ? "passes" : "fails, flagged for the reviewer"}
        </Flag>
      ) : (
        props.noManometer && <Flag kind="info">No manometer on site.</Flag>
      )}
    </section>
  );
}
