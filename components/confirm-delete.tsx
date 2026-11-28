"use client";
// A Delete button that asks first (CLAUDE.md: keep confirmations that protect
// records). First tap shows what will be deleted, then "Yes, delete" / "Cancel".
// For everyday rows (a material). Deleting a whole job uses the stronger
// "type delete" form in delete-job-section.tsx on purpose (docs/decisions.md).
import { type ReactNode, useState } from "react";
import { useFormStatus } from "react-dom";
import { Flag } from "./flag";
import styles from "./ui.module.css";

type Props = {
  /** The server action that deletes; receives the hidden fields. */
  action: (formData: FormData) => Promise<void>;
  /** Hidden fields the action needs, e.g. { materialId: "…" }. */
  fields: Record<string, string>;
  /** What will be deleted, in plain words, e.g. "Floor mastic, black". */
  what: ReactNode;
  label?: string;
};

const danger = { color: "var(--danger)" };

/** Shows "Deleting…" and can't be tapped twice while the delete runs. */
function YesButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={styles.secondary} style={danger}>
      {pending ? "Deleting…" : "Yes, delete"}
    </button>
  );
}

export function ConfirmDelete({ action, fields, what, label = "Delete" }: Props) {
  const [asking, setAsking] = useState(false);

  if (!asking) {
    return (
      <button type="button" onClick={() => setAsking(true)} className={styles.secondary} style={danger}>
        {label}
      </button>
    );
  }

  async function run(formData: FormData) {
    try {
      await action(formData);
    } finally {
      // Close the question whatever happened (deleted, or refused with a message).
      setAsking(false);
    }
  }

  return (
    <form action={run} className={styles.stack}>
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <Flag kind="error" role="alert">
        Delete {what}? This can&apos;t be undone.
      </Flag>
      <div className={styles.controls}>
        <YesButton />
        <button type="button" onClick={() => setAsking(false)} className={styles.secondary}>
          Cancel
        </button>
      </div>
    </form>
  );
}
