"use client";
import styles from "@/components/ui.module.css";

/** The "Not saved, tap to retry" bar every field form shows on a failed save. */
export function SaveStatus(props: { message: string | null; onRetry: () => void; onEdit?: () => void }) {
  if (!props.message) return null;
  return (
    <div role="alert" className={`${styles.warn} ${styles.stack}`}>
      <span>{props.message}</span>
      <div className={styles.controls}>
        <button type="button" onClick={props.onRetry} className={styles.primary}>
          Retry
        </button>
        {props.onEdit && (
          <button type="button" onClick={props.onEdit} className={styles.secondary}>
            Change it
          </button>
        )}
      </div>
    </div>
  );
}
