"use client";

import { CATEGORY_LABEL, UNIT_LABEL } from "@/components/labels";
import styles from "@/components/ui.module.css";
import type { ReviewRowInput } from "./review-types";
import { Flag } from "@/components/flag";
import { AsbestosTypeInput } from "@/components/asbestos-type-input";

type Props = {
  row: ReviewRowInput;
  page: number;
  pageLink: string;
  notes: string[];
  disabled: boolean;
  onChange: (row: ReviewRowInput) => void;
};

/** One material read from the document, editable before the job is created. */
export function RowEditor({ row, page, pageLink, notes, disabled, onChange }: Props) {
  const set = (field: keyof ReviewRowInput) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    onChange({ ...row, [field]: e.target.value });
  const id = (field: string) => `r${row.index}-${field}`;

  return (
    <div className={`${styles.card} ${styles.stack}`} style={row.keep ? undefined : { opacity: 0.55 }}>
      <div className={styles.headerRow}>
        <label className={styles.inline}>
          <input
            type="checkbox"
            checked={row.keep}
            disabled={disabled}
            onChange={(e) => onChange({ ...row, keep: e.target.checked })}
          />
          <strong>Keep</strong>
        </label>
        <a href={pageLink} target="_blank" rel="noreferrer" className={styles.muted}>
          Read from page {page} ↗
        </a>
      </div>

      {notes.map((n) => (
        <Flag key={n} kind="review">
          {n}
        </Flag>
      ))}

      <div className={styles.field}>
        <label htmlFor={id("material")} className={styles.label}>
          Material
        </label>
        <input id={id("material")} value={row.material} onChange={set("material")} disabled={disabled || !row.keep} className={styles.input} />
      </div>
      <div className={styles.grid2}>
        <div className={styles.field}>
          <label htmlFor={id("content")} className={styles.label}>
            Asbestos type and %
          </label>
          <AsbestosTypeInput id={id("content")} value={row.asbestosContent} onChange={(v) => onChange({ ...row, asbestosContent: v })} disabled={disabled || !row.keep} />
        </div>
        <div className={styles.field}>
          <label htmlFor={id("category")} className={styles.label}>
            Category
          </label>
          <select id={id("category")} value={row.category} onChange={set("category")} disabled={disabled || !row.keep} className={styles.input}>
            <option value="">Not stated</option>
            {Object.entries(CATEGORY_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className={styles.field}>
          <label htmlFor={id("condition")} className={styles.label}>
            Condition
          </label>
          <input id={id("condition")} value={row.condition} onChange={set("condition")} disabled={disabled || !row.keep} className={styles.input} />
        </div>
        <div className={styles.field}>
          <label htmlFor={id("quantity")} className={styles.label}>
            Quantity
          </label>
          <div className={styles.inline}>
            <input
              id={id("quantity")}
              inputMode="decimal"
              value={row.quantity}
              onChange={set("quantity")}
              disabled={disabled || !row.keep}
              className={styles.input}
            />
            <select aria-label="Unit" value={row.unit} onChange={set("unit")} disabled={disabled || !row.keep} className={styles.input}>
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
      <div className={styles.field}>
        <label htmlFor={id("locations")} className={styles.label}>
          Location
        </label>
        <input id={id("locations")} value={row.locations} onChange={set("locations")} disabled={disabled || !row.keep} className={styles.input} />
      </div>
      <div className={styles.field}>
        <label htmlFor={id("workArea")} className={styles.label}>
          Work area (can be filled in later; needed before confirming)
        </label>
        <input
          id={id("workArea")}
          value={row.workArea}
          onChange={set("workArea")}
          placeholder="e.g. 4th floor"
          disabled={disabled || !row.keep}
          className={styles.input}
        />
      </div>
    </div>
  );
}
