"use client";
// How one material is being removed today: one tap from the fixed list, or
// "Other" with a few words. Used by both scope screens, one material per screen.

import f from "@/components/field.module.css";
import styles from "@/components/ui.module.css";
import { REMOVAL_LABEL, REMOVAL_METHODS, type RemovalMethod } from "@/lib/checklists/removal-methods";

export type Removal = { method: RemovalMethod | null; other: string };
export const NO_REMOVAL_YET: Removal = { method: null, other: "" };

/** What's missing before saving, or null. */
export function removalProblem(r: Removal | undefined, name: string): string | null {
  if (!r?.method) return `Tap how "${name}" is being removed.`;
  if (r.method === "other" && !r.other.trim()) return `Say how "${name}" is being removed.`;
  return null;
}

export function RemovalPicker(props: {
  title: string;
  hint?: string | null;
  value: Removal;
  onChange: (r: Removal) => void;
  disabled: boolean;
  /** "Material 2 of 3" */
  position: string;
}) {
  const { value, onChange, disabled } = props;
  return (
    <section className={`${styles.card} ${styles.stack}`}>
      <p className={styles.muted}>{props.position} · how is it being removed?</p>
      <h2 style={{ margin: 0, fontSize: 20 }}>{props.title}</h2>
      {props.hint && <span className={styles.muted}>{props.hint}</span>}
      <div className={f.pair} role="group" aria-label="Removal method">
        {REMOVAL_METHODS.map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={value.method === m}
            onClick={() => onChange({ ...value, method: m })}
            disabled={disabled}
            className={styles.choice}
          >
            {REMOVAL_LABEL[m]}
          </button>
        ))}
      </div>
      {value.method === "other" && (
        <input
          aria-label="How it's being removed"
          value={value.other}
          onChange={(e) => onChange({ ...value, other: e.target.value })}
          disabled={disabled}
          placeholder="How it's being removed"
          maxLength={200}
          className={styles.input}
        />
      )}
    </section>
  );
}
