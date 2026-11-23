// A saved supervisor briefing, read-only: each answer, what changed since the
// briefing it was carried over from, and any flags for the reviewer.
import { BRIEFING_GROUPS, briefingChanges, briefingFlags, describeGroup, GROUP_LABEL } from "@/lib/checks/briefing";
import type { BriefingRecord } from "@/lib/db/morning-setup";
import { LocalTime } from "./local-time";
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
        <p className={styles.flagInfo}>Carried over from an earlier briefing you can&apos;t see.</p>
      )}
      {previous &&
        (changes.length === 0 ? (
          <p className={styles.flagInfo}>
            Same as <LocalTime iso={previous.at} withDate />, each line confirmed.
          </p>
        ) : (
          <div className={styles.flagInfo}>
            Changed since <LocalTime iso={previous.at} withDate />:
            <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>
              {changes.map((c) => (
                <li key={c.group}>
                  {GROUP_LABEL[c.group]}: {c.from} → {c.to}
                </li>
              ))}
            </ul>
          </div>
        ))}
      {flags.map((f) => (
        <p key={f} className={styles.flagWarn}>
          {f}
        </p>
      ))}
      {briefing.enteredLater && (
        <p className={styles.flagWarn}>
          Entered later (saved <LocalTime iso={briefing.savedAt} />): {briefing.laterReason}
        </p>
      )}
    </div>
  );
}
