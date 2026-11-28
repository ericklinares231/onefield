import Link from "next/link";
import { JOB_TYPE_LABEL } from "@/components/labels";
import f from "@/components/field.module.css";
import styles from "@/components/ui.module.css";
import { NEW_JOB_PROBLEM_TEXT } from "@/lib/checks/new-job";
import { requireFirmRole } from "@/lib/db/memberships";
import { requireUser } from "@/lib/db/session";
import { createJobAction } from "./actions";
import { Flag } from "@/components/flag";

export default async function NewJobPage({ params, searchParams }: PageProps<"/firms/[firmId]/jobs/new">) {
  const { firmId } = await params;
  const query = await searchParams;
  const user = await requireUser();
  const firm = await requireFirmRole(user.id, firmId, ["admin", "reviewer"]);
  const errorKey = typeof query.error === "string" ? query.error : undefined;
  const error = errorKey && errorKey in NEW_JOB_PROBLEM_TEXT
    ? NEW_JOB_PROBLEM_TEXT[errorKey as keyof typeof NEW_JOB_PROBLEM_TEXT]
    : null;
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

      {error && (
        <Flag kind="error" role="alert">
          {error}
        </Flag>
      )}

      <section className={`${styles.card} ${styles.stack}`}>
        <h2 className={styles.h2}>Quickest: type it in one line</h2>
        <p className={styles.muted}>
          e.g. &quot;Remove stucco on exterior wall, 100 Test Street, Laurel MD 20707 for Test Client&quot;. OneField fills in the job
          and its materials for you to check, and you can assign the tech on the same screen.
        </p>
        <Link href={`/firms/${firmId}/jobs/new/quick`} className={styles.linkButton}>
          Quick job
        </Link>
      </section>

      <section className={`${styles.card} ${styles.stack}`}>
        <h2 className={styles.h2}>Have the inspection report or work plan?</h2>
        <p className={styles.muted}>
          Upload the PDF and OneField fills in the job and its material list for you to check.
        </p>
        <Link href={`/firms/${firmId}/jobs/new/document`} className={`${styles.secondary} ${f.buttonLink}`}>
          Start from a document
        </Link>
      </section>

      <h2 className={styles.h2}>Or type it in</h2>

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
        <button type="submit" className={styles.secondary}>
          Create job
        </button>
      </form>
    </main>
  );
}
