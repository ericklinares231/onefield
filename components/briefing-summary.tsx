// A saved supervisor briefing, read-only: each answer, what changed since the
// briefing it was carried over from, and any flags for the reviewer.
import { BRIEFING_GROUPS, briefingChanges, briefingFlags, describeGroup, GROUP_LABEL } from "@/lib/checks/briefing";
import type { BriefingRecord } from "@/lib/db/morning-setup";
import { LocalTime } from "./local-time";
import { SavedTime } from "./saved-time";
import { Flag } from "./flag";
import styles from "./ui.module.css";

export function BriefingSummary({ briefing, previous }: { briefing: BriefingRecord; previous: BriefingRecord | null }) {
  const a = briefing.answers;
  const changes = previous ? briefingChanges(previous.answers, a) : [];
  const flags = briefingFlags(a);
  return (
    <div className={styles.stack}>
      <strong>Supervisor briefing · {briefing.workArea}</strong>
      <ul style={{ margin: 0, paddingLeft: 18 }}>
        {BRIEFING_GROUPS.map((g) => (
          <li key={g}>
            {GROUP_LABEL[g]}: {describeGroup(a, g)}
          </li>
        ))}
      </ul>
      {briefing.carriedFrom && !previous && (
        <Flag kind="info">Carried over from an earlier briefing you can&apos;t see.</Flag>
      )}
      {previous &&
        (changes.length === 0 ? (
          <Flag kind="info">
            Same as <LocalTime iso={previous.at} withDate />, each line confirmed.
          </Flag>
        ) : (
          <Flag kind="info">
            Changed since <LocalTime iso={previous.at} withDate />:
            <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>
              {changes.map((c) => (
                <li key={c.group}>
                  {GROUP_LABEL[c.group]}: {c.from} → {c.to}
                </li>
              ))}
            </ul>
          </Flag>
        ))}
      {flags.map((f) => (
        <Flag key={f} kind="review">
          {f}
        </Flag>
      ))}
      {briefing.enteredLater && (
        <Flag kind="review">
          Entered later (<SavedTime iso={briefing.savedAt} />): {briefing.laterReason}
        </Flag>
      )}
    </div>
  );
}
