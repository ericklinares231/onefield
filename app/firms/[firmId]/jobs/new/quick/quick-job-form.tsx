"use client";
// Quick job: the office types the job in one line, taps "Read it", checks the
// draft (anything not read is empty with a "!"), picks a tech if they want,
// and taps "Create job". Nothing is saved until then. The line is read in the
// browser by plain code (lib/extract/one-line.ts); the server checks it all again.

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Flag } from "@/components/flag";
import { JOB_TYPE_LABEL, ROLE_LABEL } from "@/components/labels";
import styles from "@/components/ui.module.css";
import type { Role } from "@/lib/db/memberships";
import { MAX_LINE, readOneLine } from "@/lib/extract/one-line";
import { createQuickJobAction } from "./actions";
import { QuickRow } from "./quick-row";
import type { QuickRowInput, QuickSubmission } from "./quick-types";

type Person = { userId: string; label: string; role: Role };
type Job = QuickSubmission["job"];
const EMPTY_ROW: QuickRowInput = { material: "", location: "", workArea: "", quantity: "", unit: "" };
const EXAMPLE = "Remove stucco on exterior wall, 100 Test Street, Laurel MD 20707 for Test Client";

export function QuickJobForm({ firmId, people }: { firmId: string; people: Person[] }) {
  const router = useRouter();
  const [line, setLine] = useState("");
  const [read, setRead] = useState<{ job: Job; found: Record<keyof Job, boolean>; rows: QuickRowInput[]; notes: string[][] } | null>(null);
  const [assign, setAssign] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function readIt() {
    setError(null);
    const j = readOneLine(line);
    const job: Job = { jobType: j.jobType ?? "", clientName: j.clientName ?? "", jobNumber: "", address: j.address ?? "", state: j.state ?? "" };
    setRead({
      job,
      found: { jobType: !!j.jobType, clientName: !!j.clientName, jobNumber: true, address: !!j.address, state: !!j.state },
      rows: j.rows.map((r) => ({
        material: r.material,
        location: r.location ?? "",
        workArea: r.workArea ?? "",
        quantity: r.quantity === null ? "" : r.quantity.toLocaleString("en-US"),
        unit: r.unit ?? "",
      })),
      notes: j.rows.map((r) => r.notes),
    });
  }

  async function create() {
    if (!read) return;
    setSaving(true);
    setError(null);
    try {
      const result = await createQuickJobAction(firmId, { line, job: read.job, rows: read.rows, assignUserId: assign });
      if ("error" in result) {
        setError(result.error);
        setSaving(false);
        return;
      }
      router.push(`/firms/${firmId}/jobs/${result.jobId}?msg=created-quick`);
    } catch {
      setError("Not saved. Check your connection and tap Create job again. Nothing was lost.");
      setSaving(false);
    }
  }

  if (!read) {
    return (
      <section className={`${styles.card} ${styles.stack}`}>
        <label htmlFor="line" className={styles.label}>
          Type the job in one line: what, where, the address, and &quot;for&quot; the client
        </label>
        <textarea id="line" value={line} onChange={(e) => setLine(e.target.value)} rows={3} maxLength={MAX_LINE} placeholder={EXAMPLE} className={styles.input} />
        <p className={styles.muted}>
          e.g. &quot;floor tile and mastic in Suite 410 on the 4th floor and caulk 720 LF at windows, 12 Sample Ct, Herndon VA 20170 for
          Test Client&quot;. Quantities only if you type them with a unit.
        </p>
        <button type="button" onClick={readIt} disabled={!line.trim()} className={styles.primary}>
          Read it
        </button>
      </section>
    );
  }

  const { job, found, rows } = read;
  const setJob = (patch: Partial<Job>) => setRead({ ...read, job: { ...job, ...patch } });
  const hint = (key: keyof Job) =>
    found[key] ? <span className={styles.muted}>Read from your line</span> : <Flag kind="fix">Not in your line: fill it in</Flag>;
  const input = (key: keyof Job, label: string, extra?: React.InputHTMLAttributes<HTMLInputElement>) => (
    <div className={styles.field}>
      <label htmlFor={`j-${key}`} className={styles.label}>{label}</label>
      <input id={`j-${key}`} value={job[key]} onChange={(e) => setJob({ [key]: e.target.value })} disabled={saving} className={styles.input} {...extra} />
      {key !== "jobNumber" && hint(key)}
    </div>
  );

  return (
    <div className={styles.stack} style={{ gap: 14 }}>
      <section className={`${styles.card} ${styles.stack}`}>
        <span className={styles.label}>Your line</span>
        <span>{line}</span>
        <button type="button" onClick={() => setRead(null)} disabled={saving} className={styles.secondary}>
          Change the line
        </button>
      </section>

      <section className={`${styles.card} ${styles.stack}`}>
        <h2 className={styles.h2}>Job details · check each one</h2>
        <div className={styles.field}>
          <label htmlFor="j-type" className={styles.label}>Type of job</label>
          <select id="j-type" value={job.jobType} onChange={(e) => setJob({ jobType: e.target.value })} disabled={saving} className={styles.input}>
            <option value="">Choose…</option>
            {Object.entries(JOB_TYPE_LABEL).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
          {hint("jobType")}
        </div>
        {input("clientName", "Client")}
        {input("address", "Job address")}
        <div className={styles.grid2}>
          {input("state", "State (sets the rules)", { maxLength: 2, autoCapitalize: "characters" })}
          {input("jobNumber", "Job number (optional)")}
        </div>
      </section>

      <h2 className={styles.h2}>Material list · {rows.length} read from your line</h2>
      {rows.length === 0 && (
        <Flag kind="info">No materials recognised. Add them here, or create the job anyway and the tech enters the scope on site.</Flag>
      )}
      {rows.map((row, i) => (
        <QuickRow
          key={i}
          n={i + 1}
          row={row}
          notes={read.notes[i] ?? []}
          disabled={saving}
          onChange={(next) => setRead({ ...read, rows: rows.map((r, k) => (k === i ? next : r)) })}
          onRemove={() => setRead({ ...read, rows: rows.filter((_, k) => k !== i), notes: read.notes.filter((_, k) => k !== i) })}
        />
      ))}
      <button type="button" onClick={() => setRead({ ...read, rows: [...rows, EMPTY_ROW], notes: [...read.notes, []] })} disabled={saving} className={styles.secondary}>
        + Add a material
      </button>

      <section className={`${styles.card} ${styles.stack}`}>
        <label htmlFor="assign" className={styles.label}>Assign to</label>
        <select id="assign" value={assign} onChange={(e) => setAssign(e.target.value)} disabled={saving} className={styles.input}>
          <option value="">Assign later</option>
          {people.map((p) => (
            <option key={p.userId} value={p.userId}>
              {p.label} ({ROLE_LABEL[p.role]})
            </option>
          ))}
        </select>
      </section>

      {error && (
        <Flag kind="error" role="alert">
          {error}
        </Flag>
      )}
      <button type="button" onClick={create} disabled={saving} className={styles.primary}>
        {saving ? "Creating…" : "Create job"}
      </button>
      <p className={styles.muted}>Material rows are saved as unconfirmed. A reviewer confirms each one on the job page.</p>
    </div>
  );
}
