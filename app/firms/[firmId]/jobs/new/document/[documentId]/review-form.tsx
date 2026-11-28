"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { JOB_TYPE_LABEL, UNIT_LABEL } from "@/components/labels";
import styles from "@/components/ui.module.css";
import { totalsByMaterial } from "@/lib/calc/material-totals";
import { createJobFromDocumentAction } from "./actions";
import type { ReviewJobFields, ReviewRowInput } from "./review-types";
import { RowEditor } from "./row-editor";
import { Flag } from "@/components/flag";

type Props = {
  firmId: string;
  documentId: string;
  job: ReviewJobFields;
  /** Where each job field came from: "From page 1" or "Not found in document". */
  jobHints: Record<keyof ReviewJobFields, string>;
  rows: ReviewRowInput[];
  rowInfo: { page: number; pageLink: string; notes: string[] }[];
};

export function ReviewForm({ firmId, documentId, job: initialJob, jobHints, rows: initialRows, rowInfo }: Props) {
  const router = useRouter();
  const [job, setJob] = useState(initialJob);
  const [rows, setRows] = useState(initialRows);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const kept = rows.filter((r) => r.keep);
  const totals = totalsByMaterial(
    kept.map((r) => {
      const q = Number(r.quantity.replace(/,/g, ""));
      const unit = r.unit === "SF" || r.unit === "LF" || r.unit === "each" ? r.unit : null;
      return { material: r.material, quantity: r.quantity.trim() && Number.isFinite(q) ? q : null, unit };
    }),
  ).filter((t) => t.rowCount > 1);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    // Sent by hand (not a plain form post) so nothing on screen is cleared
    // unless the server confirms the job was created.
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const result = await createJobFromDocumentAction(firmId, documentId, { job, rows });
      if ("error" in result) {
        setError(result.error);
        setSaving(false);
        return;
      }
      router.push(`/firms/${firmId}/jobs/${result.jobId}?msg=created-from-document`);
    } catch {
      setError("Not saved. Check your connection and tap Create job again. Nothing was lost.");
      setSaving(false);
    }
  }

  const field = (name: keyof ReviewJobFields, label: string, extra?: React.InputHTMLAttributes<HTMLInputElement>) => (
    <div className={styles.field}>
      <label htmlFor={name} className={styles.label}>
        {label}
      </label>
      <input
        id={name}
        value={job[name]}
        onChange={(e) => setJob({ ...job, [name]: e.target.value })}
        disabled={saving}
        className={styles.input}
        {...extra}
      />
      <span className={styles.muted}>{jobHints[name]}</span>
    </div>
  );

  return (
    <form onSubmit={submit} className={styles.stack} style={{ gap: 14 }}>
      <section className={`${styles.card} ${styles.stack}`}>
        <h2 className={styles.h2}>Job details</h2>
        <div className={styles.field}>
          <label htmlFor="jobType" className={styles.label}>
            Type of job
          </label>
          <select
            id="jobType"
            value={job.jobType}
            onChange={(e) => setJob({ ...job, jobType: e.target.value })}
            required
            disabled={saving}
            className={styles.input}
          >
            <option value="">Choose…</option>
            {Object.entries(JOB_TYPE_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <span className={styles.muted}>{jobHints.jobType}</span>
        </div>
        {field("clientName", "Client", { required: true })}
        {field("address", "Job address", { required: true })}
        <div className={styles.grid2}>
          {field("state", "State (sets the rules)", { required: true, maxLength: 2, pattern: "[A-Za-z]{2}" })}
          {field("jobNumber", "Job number (optional)")}
        </div>
      </section>

      <section className={styles.stack}>
        <h2 className={styles.h2}>
          Material list: {kept.length} of {rows.length} rows kept
        </h2>
        {rows.length === 0 && (
          <Flag kind="info">
            No materials were recognised in this document. You can create the job and add them on the job page.
          </Flag>
        )}
        {rows.map((row, i) => (
          <RowEditor
            key={row.index}
            row={row}
            page={rowInfo[i].page}
            pageLink={rowInfo[i].pageLink}
            notes={rowInfo[i].notes}
            disabled={saving}
            onChange={(next) => setRows(rows.map((r) => (r.index === next.index ? next : r)))}
          />
        ))}
      </section>

      {totals.length > 0 && (
        <section className={styles.card}>
          <h2 className={styles.h2}>Totals (added up by the app)</h2>
          <ul className={styles.list}>
            {totals.map((t) => (
              <li key={`${t.material}|${t.unit}`} className={styles.row}>
                {t.material}: {t.total.toLocaleString("en-US")} {UNIT_LABEL[t.unit]} ({t.rowCount} rows)
              </li>
            ))}
          </ul>
        </section>
      )}

      {error && (
        <Flag kind="error" role="alert">
          {error}
        </Flag>
      )}
      <button type="submit" disabled={saving} className={styles.primary}>
        {saving ? "Creating…" : "Create job"}
      </button>
      <p className={styles.muted}>
        Rows are saved as unconfirmed. A reviewer confirms each one on the job page before the job goes live.
      </p>
    </form>
  );
}
