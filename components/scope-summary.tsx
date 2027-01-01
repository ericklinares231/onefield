// Today's scope for one work area, read-only: each material with how it's
// removed, and its flag (not on the list, scope change recorded, entered by
// tech). Whether it's on the list is worked out now, never stored.
import { describeRemoval } from "@/lib/checklists/removal-methods";
import { describeRow, type ListRow, needsScopeChange, scopeFlag, scopeStatus } from "@/lib/checks/scope";
import type { ScopeRecord } from "@/lib/db/visit-scope";
import { Flag } from "./flag";
import { SetupLink } from "./setup-link";
import { SavedTime } from "./saved-time";
import styles from "./ui.module.css";

export function ScopeSummary(props: {
  scope: ScopeRecord;
  rows: ListRow[];
  workArea: string;
  /** Ids of scope changes still on this phone (offline step B2). */
  notSent?: Set<string>;
  /** On the tech's own screens: a link to record a missing scope change. */
  changeHref?: (itemId: string) => string;
}) {
  const { scope, rows, workArea } = props;
  if (scope.noRemoval && scope.items.length === 0) return <span>No removal today (prep / setup only).</span>;
  return (
    <div className={styles.stack}>
      {scope.noRemoval && <span>Started as no removal today (prep / setup only); added later:</span>}
      {scope.items.map((item) => {
        const status = scopeStatus(
          item.materialId
            ? { materialId: item.materialId, typedMaterial: null, typedLocation: null }
            : { materialId: null, typedMaterial: item.typedMaterial ?? "", typedLocation: item.typedLocation ?? "" },
          rows,
          workArea,
        );
        const change = scope.changes.find((c) => c.scopeItemId === item.id) ?? null;
        const flag = scopeFlag(status, workArea, change, change !== null && props.notSent?.has(change.id));
        const name =
          status.kind === "on-list" || status.kind === "other-area" || status.kind === "no-area"
            ? describeRow(status.row)
            : `${item.typedMaterial} · ${item.typedLocation}`;
        return (
          <div key={item.id} className={styles.stack} style={{ borderTop: "1px solid var(--line)", paddingTop: 8 }}>
            <span>
              <strong>{name}</strong>
              <br />
              {describeRemoval(item.removalMethod, item.removalOther)}
            </span>
            {flag && <Flag kind={flag.level}>{flag.text}</Flag>}
            {change?.basisNote && <span className={styles.muted}>Scope change note: {change.basisNote}</span>}
            {!change && needsScopeChange(status) && props.changeHref && (
              <SetupLink href={props.changeHref(item.id)} className={styles.linkButton}>
                Record the scope change
              </SetupLink>
            )}
            {item.enteredLater && (
              <Flag kind="review">
                Entered later (<SavedTime iso={item.savedAt} />): {item.laterReason}
              </Flag>
            )}
          </div>
        );
      })}
    </div>
  );
}
