// "Sampling minimums" on a visit: for each work area, today's work, each rule's
// count against what it needs (and why), and the IH's on-site changes. On the
// tech's open visit, today's work and the minimums can be changed here.
import { ActivitiesForm } from "@/components/activities-form";
import { ChangeMinimumForm } from "@/components/change-minimum-form";
import { Flag } from "@/components/flag";
import { LocalTime } from "@/components/local-time";
import styles from "@/components/ui.module.css";
import { activitiesText, RULE_LABEL } from "@/lib/checks/minimums";
import { type AreaMinimums, NO_MINIMUMS_TEXT, type WorkerLine } from "@/lib/checks/visit-minimums";

export function WorkAreaMinimums(props: {
  areas: AreaMinimums[];
  workerLines: WorkerLine[];
  noMinimums: boolean;
  firmId: string;
  visitId: string;
  editable: boolean;
}) {
  if (props.areas.length === 0 && props.workerLines.length === 0) return null;
  return (
    <section className={`${styles.card} ${styles.stack}`}>
      <h2 className={styles.h2}>Today&apos;s work and sampling minimums</h2>
      {props.noMinimums && <Flag kind="review">{NO_MINIMUMS_TEXT}</Flag>}
      {props.areas.map((a) => (
        <div key={a.workArea} className={`${styles.itemCard} ${styles.stack}`}>
          <strong>{a.workArea}</strong>
          {props.editable ? (
            <ActivitiesForm key={a.today?.id ?? "none"} firmId={props.firmId} visitId={props.visitId} workArea={a.workArea} current={a.today} previous={a.previous} />
          ) : a.today ? (
            <span>
              Today&apos;s work: <strong>{activitiesText(a.today)}</strong>
            </span>
          ) : (
            <Flag kind="review">Today&apos;s work wasn&apos;t answered, so the minimums couldn&apos;t be checked.</Flag>
          )}
          {a.lines.map((l) =>
            l.met ? (
              <span key={l.rule}>✓ {l.text}</span>
            ) : (
              <Flag key={l.rule} kind="review">
                {l.text}
              </Flag>
            ),
          )}
          {a.changesToday.map((c) => (
            <Flag key={c.id} kind="info">
              <LocalTime iso={c.savedAt} />: {RULE_LABEL[c.rule]} set to {c.minimum} {c.appliesTo === "today" ? "for today" : "for the rest of the job"} by {c.by}: {c.reason}
            </Flag>
          ))}
          {props.editable && a.today && <ChangeMinimumForm firmId={props.firmId} visitId={props.visitId} workArea={a.workArea} rules={a.lines.map((l) => l.rule)} />}
        </div>
      ))}
      {props.workerLines.length > 0 && (
        <div className={`${styles.itemCard} ${styles.stack}`}>
          <strong>Workers with personal samples</strong>
          {props.workerLines.map((l) =>
            l.met ? (
              <span key={l.workerId}>✓ {l.text}</span>
            ) : (
              <Flag key={l.workerId} kind="review">
                {l.text}
              </Flag>
            ),
          )}
        </div>
      )}
    </section>
  );
}
