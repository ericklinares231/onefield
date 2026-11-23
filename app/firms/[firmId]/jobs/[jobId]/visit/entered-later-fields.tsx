"use client";
// "This happened earlier": a tickbox that opens a time and a reason. Used by
// every field form that can record something after the fact.
import styles from "@/components/ui.module.css";
import { typedTimeToIso } from "@/lib/db/use-field-save";
import type { EnteredLater } from "@/lib/db/field-save-types";

export type LaterState = { earlier: boolean; time: string; reason: string };
export const NOT_LATER: LaterState = { earlier: false, time: "", reason: "" };

/** The EnteredLater to send, null for a live tap, or the problem to show. */
export function enteredLaterFrom(s: LaterState, timeMissing: string, reasonMissing: string): EnteredLater | null | { problem: string } {
  if (!s.earlier) return null;
  const at = typedTimeToIso(s.time);
  if (!at) return { problem: timeMissing };
  if (!s.reason.trim()) return { problem: reasonMissing };
  return { at, reason: s.reason };
}

export function EnteredLaterFields(props: {
  id: string;
  value: LaterState;
  onChange: (v: LaterState) => void;
  disabled: boolean;
  checkboxLabel: string;
  timeLabel: string;
  reasonPlaceholder: string;
}) {
  const { id, value, onChange, disabled } = props;
  return (
    <>
      <label className={styles.inline}>
        <input type="checkbox" checked={value.earlier} onChange={(e) => onChange({ ...value, earlier: e.target.checked })} disabled={disabled} />
        {props.checkboxLabel}
      </label>
      {value.earlier && (
        <div className={styles.grid2}>
          <div className={styles.field}>
            <label htmlFor={`${id}Time`} className={styles.label}>
              {props.timeLabel}
            </label>
            <input id={`${id}Time`} type="time" value={value.time} onChange={(e) => onChange({ ...value, time: e.target.value })} disabled={disabled} className={styles.input} />
          </div>
          <div className={styles.field}>
            <label htmlFor={`${id}Reason`} className={styles.label}>
              Why it&apos;s entered later
            </label>
            <input id={`${id}Reason`} value={value.reason} onChange={(e) => onChange({ ...value, reason: e.target.value })} disabled={disabled} placeholder={props.reasonPlaceholder} className={styles.input} />
          </div>
        </div>
      )}
    </>
  );
}
