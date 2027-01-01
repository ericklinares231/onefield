// A saved pre-work inspection, read-only: bullets from tapped items only, the
// manometer result (calculated), and whether work was authorized.
import { crewText } from "@/lib/checks/crew";
import { checkPressure, formatReading } from "@/lib/checks/pressure";
import { inspectionBullets, itemsFor } from "@/lib/checklists/pre-work";
import { type RecheckRecord, workStatus } from "@/lib/checks/work-status";
import type { BriefingRecord, InspectionRecord } from "@/lib/db/morning-setup";
import { LocalTime } from "./local-time";
import { SavedTime } from "./saved-time";
import { Flag } from "./flag";
import styles from "./ui.module.css";

/**
 * `rechecks: "inline"` (field screens) lists the re-checks here; "apart" (the
 * daily report) leaves them out, so each shows at its own time.
 */
export function InspectionSummary({
  inspection,
  briefing,
  rechecks = "inline",
  authorizationNotSent = false,
}: {
  inspection: InspectionRecord;
  briefing: BriefingRecord;
  rechecks?: "inline" | "apart";
  /** The work authorization is still on this phone (offline step B2): never shown as done. */
  authorizationNotSent?: boolean;
}) {
  const bullets = inspectionBullets(inspection.items, briefing.answers, briefing.workArea);
  const pressure = checkPressure(inspection.manometer);
  const shown = itemsFor(briefing.answers).length;
  const crew = crewText(inspection.crew);
  const work = workStatus(inspection, inspection.rechecks, briefing.answers.containment);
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
      {briefing.answers.containment === "none" ? (
        <span>No containment: no manometer reading needed.</span>
      ) : pressure.status === "no-manometer" ? (
        <Flag kind="review">No manometer on site, so containment pressure couldn&apos;t be checked.</Flag>
      ) : pressure.status === "pass" ? (
        <Flag kind="ok">Manometer {formatReading(pressure.reading)}: passes (-0.020 or more negative).</Flag>
      ) : (
        <Flag kind="review">
          Manometer {formatReading(pressure.reading)}: does not meet -0.020 in. w.c. Flagged for the reviewer.
        </Flag>
      )}
      {inspection.workAuthorized ? (
        <span>{authorizationNotSent ? "Work authorized on this phone, not sent yet." : "Work authorized to start."}</span>
      ) : (
        <Flag kind="review">At the inspection: {inspection.notAuthorizedReason}</Flag>
      )}
      {rechecks === "inline" && inspection.rechecks.map((r) => <RecheckSummary key={r.id} recheck={r} />)}
      {rechecks === "inline" && work.authorized && work.byRecheck && (
        <Flag kind={authorizationNotSent ? "waiting" : "ok"}>
          Work authorized {authorizationNotSent ? "on this phone " : ""}at <LocalTime iso={work.at} /> after a re-check{authorizationNotSent ? ", not sent yet" : ""}.
        </Flag>
      )}
      {inspection.enteredLater && (
        <Flag kind="review">
          Entered later (<SavedTime iso={inspection.savedAt} />): {inspection.laterReason}
        </Flag>
      )}
    </div>
  );
}

/** One "Fix and check again": the cause, the fix and the new reading, worked out. */
export function RecheckSummary({ recheck: r, workArea }: { recheck: RecheckRecord; workArea?: string }) {
  const pressure = r.reading === null ? null : checkPressure({ reading: r.reading });
  const words = (
    <>
      {workArea ? `Re-check · ${workArea} at ` : "Re-check at "}
      <LocalTime iso={r.at} />: cause: {r.cause}. Fixed: {r.fix}.
      {pressure && pressure.status !== "no-manometer" && (
        <> Manometer {formatReading(pressure.reading)}: {pressure.status === "pass" ? "passes" : "still fails"}.</>
      )}
      {r.workAuthorized ? " Work authorized." : " Work still stopped."}
      {r.enteredLater && (
        <>
          {" "}Entered later (<SavedTime iso={r.savedAt} />): {r.laterReason}
        </>
      )}
    </>
  );
  return pressure?.status === "fail" || !r.workAuthorized || r.enteredLater ? <Flag kind="review">{words}</Flag> : <span>{words}</span>;
}
