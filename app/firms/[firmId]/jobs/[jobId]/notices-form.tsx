"use client";
// Notifications and permits for a job (office). "Needed" is the default; "Not
// needed" asks why (Residential, or a typed reason) and the reviewer sees it.
// Dates and permit numbers already saved are kept either way (hidden, not erased).
import { useState } from "react";
import { ChoiceButtons } from "@/components/choice-buttons";
import { Flag } from "@/components/flag";
import { LocalTime } from "@/components/local-time";
import styles from "@/components/ui.module.css";
import { RESIDENTIAL } from "@/lib/checks/notices";
import type { Job } from "@/lib/db/jobs";

type Reason = "residential" | "other";

export function NoticesForm({ job, action }: { job: Job; action: (formData: FormData) => Promise<void> }) {
  const saved = job.noticesNotNeeded;
  const [needed, setNeeded] = useState<boolean>(saved === null);
  const [reason, setReason] = useState<Reason | null>(saved === null ? null : saved === RESIDENTIAL ? "residential" : "other");
  const [other, setOther] = useState(saved !== null && saved !== RESIDENTIAL ? saved : "");
  const answered = needed || reason === "residential" || (reason === "other" && other.trim() !== "");

  return (
    <section className={styles.card}>
      <h2 className={styles.h2}>Notifications and permits</h2>
      <form action={action} className={styles.stack}>
        <input type="hidden" name="noticesNeeded" value={needed ? "yes" : "no"} />
        <input type="hidden" name="notNeededReason" value={reason ?? ""} />

        <span className={styles.label}>Does this job need notifications and permits?</span>
        <ChoiceButtons
          label="Notifications needed"
          options={[
            { value: true, text: "Needed" },
            { value: false, text: "Not needed" },
          ]}
          value={needed}
          onChange={setNeeded}
        />

        {job.noticesDecidedBy && job.noticesDecidedAt && (
          <Flag kind="info">
            {saved === null ? "Marked needed" : `Marked not needed (${saved})`} by {job.noticesDecidedBy},{" "}
            <LocalTime iso={job.noticesDecidedAt} withDate />.
          </Flag>
        )}

        {!needed && (
          <>
            <span className={styles.label}>Why not?</span>
            <ChoiceButtons
              label="Why notifications aren't needed"
              options={[
                { value: "residential" as Reason, text: "Residential" },
                { value: "other" as Reason, text: "Other" },
              ]}
              value={reason}
              onChange={setReason}
            />
            {reason === "other" && (
              <div className={styles.field}>
                <label htmlFor="notNeededOther" className={styles.label}>
                  Reason
                </label>
                <input
                  id="notNeededOther"
                  name="notNeededOther"
                  value={other}
                  onChange={(e) => setOther(e.target.value)}
                  maxLength={200}
                  required
                  placeholder="e.g. Notice filed by the abatement contractor"
                  className={styles.input}
                />
              </div>
            )}
          </>
        )}

        <div className={styles.stack}>
          <div className={styles.grid2}>
            <div className={styles.field} style={needed ? undefined : { display: "none" }}>
              <label htmlFor="neshapNoticeDate" className={styles.label}>
                NESHAP / DEQ notice date
              </label>
              <input id="neshapNoticeDate" name="neshapNoticeDate" type="date" defaultValue={job.neshapNoticeDate ?? ""} className={styles.input} />
            </div>
            {/* Virginia DOLI still applies unless the job is residential. */}
            <div className={styles.field} style={needed || reason === "other" ? undefined : { display: "none" }}>
              <label htmlFor="doliNoticeDate" className={styles.label}>
                DOLI notice date (VA, friable)
              </label>
              <input id="doliNoticeDate" name="doliNoticeDate" type="date" defaultValue={job.doliNoticeDate ?? ""} className={styles.input} />
            </div>
          </div>
          <div className={styles.field} style={needed ? undefined : { display: "none" }}>
            <label htmlFor="permitNumbers" className={styles.label}>
              Permit numbers
            </label>
            <input id="permitNumbers" name="permitNumbers" defaultValue={job.permitNumbers ?? ""} className={styles.input} />
          </div>
        </div>

        {!needed && (
          <Flag kind="info">
            {reason === "other"
              ? "The NESHAP date and permit numbers already saved are kept, just hidden. The DOLI date still counts for Virginia friable material."
              : "Dates and permit numbers already saved are kept, just hidden."}
          </Flag>
        )}
        <button type="submit" disabled={!answered} className={styles.secondary}>
          Save notifications
        </button>
      </form>
    </section>
  );
}
