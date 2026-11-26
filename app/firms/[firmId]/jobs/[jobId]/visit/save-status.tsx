"use client";
import { Flag, FlagWithActions } from "@/components/flag";
import { LocalTime } from "@/components/local-time";
import styles from "@/components/ui.module.css";

/** The "Not saved, tap to retry" message every field form shows on a failed save. */
export function SaveStatus(props: { message: string | null; onRetry: () => void; onEdit?: () => void }) {
  if (!props.message) return null;
  return (
    <FlagWithActions
      kind="not-saved"
      role="alert"
      actions={
        <div className={styles.stack}>
          <button type="button" onClick={props.onRetry} className={styles.primary} style={{ margin: 0 }}>
            Retry
          </button>
          {props.onEdit && (
            <button type="button" onClick={props.onEdit} className={styles.secondary}>
              Change it
            </button>
          )}
        </div>
      }
    >
      {props.message}
    </FlagWithActions>
  );
}

/** "Saved ✓ 6:42", shown only after the server has confirmed. */
export function SavedNote({ at, what }: { at: string | null; what: string }) {
  if (!at) return null;
  return (
    <Flag kind="ok" role="status">
      {what} saved at <LocalTime iso={at} />.
    </Flag>
  );
}
