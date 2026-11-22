import Link from "next/link";
import { JOB_TYPE_LABEL } from "@/components/labels";
import styles from "@/components/ui.module.css";
import { requireFirmRole } from "@/lib/db/memberships";
import { requireUser } from "@/lib/db/session";
import { createJobAction } from "./actions";

const ERRORS: Record<string, string> = {
  type: "Choose the type of job.",
  client: "Enter the client's name.",
  address: "Enter the job address.",
  state: "Enter the state as two letters, e.g. VA.",
};

export default async function NewJobPage({ params, searchParams }: PageProps<"/firms/[firmId]/jobs/new">) {
  const { firmId } = await params;
  const query = await searchParams;
  const user = await requireUser();
  const firm = await requireFirmRole(user.id, firmId, ["admin", "reviewer"]);
  const errorKey = typeof query.error === "string" ? query.error : undefined;
  const create = createJobAction.bind(null, firmId);

  return (
    <main className={styles.page}>
      <Link href={`/firms/${firmId}/jobs`} className={styles.back}>
        ← Jobs
      </Link>
      <header className={styles.header}>
        <p className={styles.muted}>{firm.firmName}</p>
        <h1 className={styles.title}>New job</h1>
      </header>

      {errorKey && ERRORS[errorKey] && (
        <p role="alert" className={styles.warn}>
          {ERRORS[errorKey]}
        </p>
      )}

      <form action={create} className={`${styles.card} ${styles.stack}`}>
        <div className={styles.field}>
          <label htmlFor="jobType" className={styles.label}>
            Type of job
          </label>
          <select id="jobType" name="jobType" defaultValue="asbestos_monitoring" className={styles.input}>
            {Object.entries(JOB_TYPE_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className={styles.field}>
          <label htmlFor="clientName" className={styles.label}>
            Client
          </label>
          <input id="clientName" name="clientName" required className={styles.input} />
        </div>
        <div className={styles.field}>
          <label htmlFor="address" className={styles.label}>
            Job address
          </label>
          <input
            id="address"
            name="address"
            required
            placeholder="Street, city, state ZIP"
            className={styles.input}
          />
        </div>
        <div className={styles.grid2}>
          <div className={styles.field}>
            <label htmlFor="state" className={styles.label}>
              State (sets the rules)
            </label>
            <input
              id="state"
              name="state"
              required
              maxLength={2}
              placeholder="VA"
              autoCapitalize="characters"
              className={styles.input}
            />
          </div>
          <div className={styles.field}>
            <label htmlFor="jobNumber" className={styles.label}>
              Job number (optional)
            </label>
            <input id="jobNumber" name="jobNumber" className={styles.input} />
          </div>
        </div>
        <button type="submit" className={styles.primary}>
          Create job
        </button>
      </form>
    </main>
  );
}
