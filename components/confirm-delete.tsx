"use client";
// A Delete button that asks first (CLAUDE.md: keep confirmations that protect
// records). First tap shows what will be deleted, then "Yes, delete" / "Cancel".
import { type ReactNode, useState } from "react";
import { Flag } from "./flag";
import styles from "./ui.module.css";

type Props = {
  /** The server action that deletes; receives the hidden fields. */
  action: (formData: FormData) => Promise<void>;
  /** Hidden fields the action needs, e.g. { materialId: "…" }. */
  fields: Record<string, string>;
  /** What will be deleted, in plain words, e.g. "Floor mastic, black (4th floor)". */
  what: ReactNode;
  label?: string;
};

export function ConfirmDelete({ action, fields, what, label = "Delete" }: Props) {
  const [asking, setAsking] = useState(false);

  if (!asking) {
    return (
      <button type="button" onClick={() => setAsking(true)} className={styles.secondary} style={{ color: "var(--danger)" }}>
        {label}
      </button>
    );
  }

  return (
    <form action={action} className={styles.stack}>
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <Flag kind="error" role="alert">
        Delete {what}? This can&apos;t be undone.
      </Flag>
      <div className={styles.controls}>
        <button type="submit" className={styles.secondary} style={{ color: "var(--danger)" }}>
          Yes, delete
        </button>
        <button type="button" onClick={() => setAsking(false)} className={styles.secondary}>
          Cancel
        </button>
      </div>
    </form>
  );
}
