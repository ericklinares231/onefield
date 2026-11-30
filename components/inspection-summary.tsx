// A saved pre-work inspection, read-only: bullets from tapped items only, the
// manometer result (calculated), and whether work was authorized.
import { crewText } from "@/lib/checks/crew";
import { checkPressure, formatReading } from "@/lib/checks/pressure";
import { inspectionBullets, itemsFor } from "@/lib/checklists/pre-work";
import type { BriefingRecord, InspectionRecord } from "@/lib/db/morning-setup";
import { LocalTime } from "./local-time";
import { Flag } from "./flag";
import styles from "./ui.module.css";

export function InspectionSummary({ inspection, briefing }: { inspection: InspectionRecord; briefing: BriefingRecord }) {
  const bullets = inspectionBullets(inspection.items, briefing.answers, briefing.workArea);
  const pressure = checkPressure(inspection.manometer);
  const shown = itemsFor(briefing.answers).length;
  const crew = crewText(inspection.crew);
  return (
    <div className={styles.stack}>
      <strong>Pre-work inspection · {briefing.workArea}</strong>
      {crew && (inspection.crew?.licensed ? <span>{crew}</span> : <Flag kind="review">{crew} Flagged for the reviewer.</Flag>)}
      {bullets.length === 0 ? (
        <p className={styles.muted}>No checklist items were tapped, so the report lists no findings.</p>
      ) : (
        <>
          <span>The IH observed the following:</span>
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            {bullets.map((b) => (
              <li key={b.item} style={b.problem ? { listStyle: "none", marginLeft: -18 } : undefined}>
                {b.problem ? <Flag kind="review">{b.text}</Flag> : b.text}
              </li>
            ))}
          </ul>
          <span className={styles.muted}>
            {bullets.length} of {shown} checklist items tapped.
          </span>
        </>
      )}
      {pressure.status === "no-manometer" ? (
        <Flag kind="info">No manometer on site.</Flag>
      ) : pressure.status === "pass" ? (
        <Flag kind="ok">Manometer {formatReading(pressure.reading)}: passes (-0.020 or more negative).</Flag>
      ) : (
        <Flag kind="review">
          Manometer {formatReading(pressure.reading)}: does not meet -0.020 in. w.c. Flagged for the reviewer.
        </Flag>
      )}
      {inspection.workAuthorized ? (
        <span>Work authorized to start.</span>
      ) : (
        <Flag kind="review">Work not authorized yet: {inspection.notAuthorizedReason}</Flag>
      )}
      {inspection.enteredLater && (
        <Flag kind="review">
          Entered later (saved <LocalTime iso={inspection.savedAt} />): {inspection.laterReason}
        </Flag>
      )}
    </div>
  );
}
