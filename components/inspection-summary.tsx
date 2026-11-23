// A saved pre-work inspection, read-only: bullets from tapped items only, the
// manometer result (calculated), and whether work was authorized.
import { checkPressure, formatReading } from "@/lib/checks/pressure";
import { inspectionBullets, itemsFor } from "@/lib/checklists/pre-work";
import type { BriefingRecord, InspectionRecord } from "@/lib/db/morning-setup";
import { LocalTime } from "./local-time";
import styles from "./ui.module.css";

export function InspectionSummary({ inspection, briefing }: { inspection: InspectionRecord; briefing: BriefingRecord }) {
  const bullets = inspectionBullets(inspection.items, briefing.answers, briefing.workArea);
  const pressure = checkPressure(inspection.manometer);
  const shown = itemsFor(briefing.answers).length;
  return (
    <div className={styles.stack}>
      <strong>Pre-work inspection · {briefing.workArea}</strong>
      {bullets.length === 0 ? (
        <p className={styles.muted}>No checklist items were tapped, so the report lists no findings.</p>
      ) : (
        <>
          <span>The IH observed the following:</span>
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            {bullets.map((b) => (
              <li key={b.item} className={b.problem ? styles.flagWarn : undefined}>
                {b.text}
              </li>
            ))}
          </ul>
          <span className={styles.muted}>
            {bullets.length} of {shown} checklist items tapped.
          </span>
        </>
      )}
      {pressure.status === "no-manometer" ? (
        <p className={styles.flagInfo}>No manometer on site.</p>
      ) : pressure.status === "pass" ? (
        <p className={styles.ok}>Manometer {formatReading(pressure.reading)}: passes (-0.020 or more negative).</p>
      ) : (
        <p className={styles.flagWarn}>
          Manometer {formatReading(pressure.reading)}: does not meet -0.020 in. w.c. Flagged for the reviewer.
        </p>
      )}
      {inspection.workAuthorized ? (
        <span>Work authorized to start.</span>
      ) : (
        <p className={styles.flagWarn}>Work not authorized yet: {inspection.notAuthorizedReason}</p>
      )}
      {inspection.enteredLater && (
        <p className={styles.flagWarn}>
          Entered later (saved <LocalTime iso={inspection.savedAt} />): {inspection.laterReason}
        </p>
      )}
    </div>
  );
}
