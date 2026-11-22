import { JOB_STATUS_LABEL } from "@/components/labels";
import styles from "@/components/ui.module.css";
import type { AssignedPerson } from "@/lib/db/job-people";
import type { Job, JobStatus } from "@/lib/db/jobs";
import type { TeamMember } from "@/lib/db/team";

type Action = (formData: FormData) => Promise<void>;

export function TechsSection(props: {
  assigned: AssignedPerson[];
  members: TeamMember[];
  assignAction: Action;
  unassignAction: Action;
}) {
  const assignedIds = new Set(props.assigned.map((a) => a.userId));
  const available = props.members.filter((m) => m.active && !assignedIds.has(m.userId));

  return (
    <section className={styles.card}>
      <h2 className={styles.h2}>Assigned techs</h2>
      {props.assigned.length === 0 ? (
        <p className={styles.muted}>Nobody is assigned yet.</p>
      ) : (
        <ul className={styles.list}>
          {props.assigned.map((a) => (
            <li key={a.userId} className={styles.row}>
              <span className={styles.name}>{a.name ?? a.email}</span>
              <form action={props.unassignAction}>
                <input type="hidden" name="userId" value={a.userId} />
                <button type="submit" className={styles.secondary}>
                  Remove
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
      {available.length > 0 && (
        <form action={props.assignAction} className={styles.inline} style={{ marginTop: 10 }}>
          <label htmlFor="assignUser" className={styles.srOnly}>
            Person to assign
          </label>
          <select id="assignUser" name="userId" defaultValue="" required className={styles.small}>
            <option value="" disabled>
              Choose someone…
            </option>
            {available.map((m) => (
              <option key={m.userId} value={m.userId}>
                {m.name ?? m.email}
              </option>
            ))}
          </select>
          <button type="submit" className={styles.secondary}>
            Assign
          </button>
        </form>
      )}
    </section>
  );
}

export function NoticesSection({ job, action }: { job: Job; action: Action }) {
  return (
    <section className={styles.card}>
      <h2 className={styles.h2}>Notifications and permits</h2>
      <form action={action} className={styles.stack}>
        <div className={styles.grid2}>
          <div className={styles.field}>
            <label htmlFor="neshapNoticeDate" className={styles.label}>
              NESHAP / DEQ notice date
            </label>
            <input
              id="neshapNoticeDate"
              name="neshapNoticeDate"
              type="date"
              defaultValue={job.neshapNoticeDate ?? ""}
              className={styles.input}
            />
          </div>
          <div className={styles.field}>
            <label htmlFor="doliNoticeDate" className={styles.label}>
              DOLI notice date (VA, friable)
            </label>
            <input
              id="doliNoticeDate"
              name="doliNoticeDate"
              type="date"
              defaultValue={job.doliNoticeDate ?? ""}
              className={styles.input}
            />
          </div>
        </div>
        <div className={styles.field}>
          <label htmlFor="permitNumbers" className={styles.label}>
            Permit numbers
          </label>
          <input
            id="permitNumbers"
            name="permitNumbers"
            defaultValue={job.permitNumbers ?? ""}
            className={styles.input}
          />
        </div>
        <button type="submit" className={styles.secondary}>
          Save notifications
        </button>
      </form>
    </section>
  );
}

const NEXT_STATUS: Record<JobStatus, { to: JobStatus; label: string } | null> = {
  setup: { to: "active", label: "Mark job active" },
  active: { to: "complete", label: "Mark job complete" },
  complete: null,
};

export function StatusControl({ job, action }: { job: Job; action: Action }) {
  const next = NEXT_STATUS[job.status];
  return (
    <div className={styles.inline}>
      <span className={styles.badge}>{JOB_STATUS_LABEL[job.status]}</span>
      {next && (
        <form action={action}>
          <input type="hidden" name="status" value={next.to} />
          <button type="submit" className={styles.secondary}>
            {next.label}
          </button>
        </form>
      )}
    </div>
  );
}
