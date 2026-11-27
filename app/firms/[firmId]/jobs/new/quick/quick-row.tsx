"use client";
// One material row of a quick job, editable before the job is created.

import { Flag } from "@/components/flag";
import { UNIT_LABEL } from "@/components/labels";
import styles from "@/components/ui.module.css";
import type { QuickRowInput } from "./quick-types";

export function QuickRow(props: {
  n: number;
  row: QuickRowInput;
  notes: string[];
  disabled: boolean;
  onChange: (row: QuickRowInput) => void;
  onRemove: () => void;
}) {
  const { n, row, disabled } = props;
  const set = (field: keyof QuickRowInput) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    props.onChange({ ...row, [field]: e.target.value });
  const id = (f: string) => `q${n}-${f}`;
  return (
    <div className={`${styles.card} ${styles.stack}`}>
      <div className={styles.headerRow}>
        <strong>Material {n}</strong>
        <button type="button" onClick={props.onRemove} disabled={disabled} className={styles.secondary}>
          Remove
        </button>
      </div>
      {props.notes.map((note) => (
        <Flag key={note} kind="review">
          {note}
        </Flag>
      ))}
      <div className={styles.grid2}>
        <div className={styles.field}>
          <label htmlFor={id("m")} className={styles.label}>Material</label>
          <input id={id("m")} value={row.material} onChange={set("material")} disabled={disabled} maxLength={200} className={styles.input} />
        </div>
        <div className={styles.field}>
          <label htmlFor={id("w")} className={styles.label}>Work area</label>
          <input id={id("w")} value={row.workArea} onChange={set("workArea")} disabled={disabled} maxLength={200} placeholder="e.g. Exterior, 4th floor" className={styles.input} />
          {!row.workArea.trim() && <span className={styles.flagWarn}>! Not in your line: type it (the tech picks scope by work area).</span>}
        </div>
        <div className={styles.field}>
          <label htmlFor={id("l")} className={styles.label}>Where (optional)</label>
          <input id={id("l")} value={row.location} onChange={set("location")} disabled={disabled} maxLength={200} placeholder="e.g. exterior wall, Suite 410" className={styles.input} />
        </div>
        <div className={styles.field}>
          <label htmlFor={id("q")} className={styles.label}>Quantity (optional)</label>
          <div className={styles.inline}>
            <input id={id("q")} value={row.quantity} onChange={set("quantity")} disabled={disabled} inputMode="decimal" placeholder="820" className={styles.input} style={{ minWidth: 0, flex: 1 }} />
            <label htmlFor={id("u")} className={styles.srOnly}>Unit</label>
            <select id={id("u")} value={row.unit} onChange={set("unit")} disabled={disabled} className={styles.input}>
              <option value="">Unit</option>
              {Object.entries(UNIT_LABEL).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>
    </div>
  );
}
