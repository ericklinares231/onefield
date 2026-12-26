import { JOB_STATUS_LABEL, ROLE_LABEL } from "@/components/labels";
import styles from "@/components/ui.module.css";
import type { AssignedPerson } from "@/lib/db/job-people";
import type { Job, JobStatus } from "@/lib/db/jobs";
import type { TeamMember } from "@/lib/db/team";

type Action = (formData: FormData) => Promise<void>;

export function PeopleSection(props: {
  assigned: AssignedPerson[];
  members: TeamMember[];
  assignAction: Action;
  unassignAction: Action;
}) {
  const assignedIds = new Set(props.assigned.map((a) => a.userId));
  const available = props.members.filter((m) => m.active && !assignedIds.has(m.userId));
  // Techs and reviewers both do visits; the role shows who is who.
  const byId = new Map(props.members.map((m) => [m.userId, m]));
  const roleOf = (userId: string) => {
    const m = byId.get(userId);
    return m && m.active ? ROLE_LABEL[m.role] : "no longer in the firm";
  };

  return (
    <section className={styles.card}>
      <h2 className={styles.h2}>Assigned people</h2>
      {props.assigned.length === 0 ? (
        <p className={styles.muted}>Nobody is assigned yet.</p>
      ) : (
        <ul className={styles.list}>
          {props.assigned.map((a) => (
            <li key={a.userId} className={styles.row}>
              <span className={styles.name}>
                {a.name ?? a.email}
                <span className={styles.muted}> · {roleOf(a.userId)}</span>
              </span>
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
                {m.name ?? m.email} ({ROLE_LABEL[m.role]})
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

const NEXT_STATUS: Record<JobStatus, { to: JobStatus; label: string } | null> = {
  setup: { to: "active", label: "Mark job active" },
  active: { to: "complete", label: "Mark job complete" },
  complete: null,
  cancelled: null,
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
