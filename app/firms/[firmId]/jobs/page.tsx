import Link from "next/link";
import { JOB_STATUS_LABEL, JOB_TYPE_LABEL } from "@/components/labels";
import styles from "@/components/ui.module.css";
import { listFirmJobs } from "@/lib/db/jobs";
import { requireFirmRole } from "@/lib/db/memberships";
import { requireUser } from "@/lib/db/session";
import { Flag } from "@/components/flag";

export default async function JobsPage({ params, searchParams }: PageProps<"/firms/[firmId]/jobs">) {
  const { firmId } = await params;
  const query = await searchParams;
  const user = await requireUser();
  const firm = await requireFirmRole(user.id, firmId, ["admin", "reviewer", "tech"]);
  const isOffice = firm.role !== "tech";
  const jobs = await listFirmJobs(firmId);

  return (
    <main className={`${styles.page} ${styles.wide}`}>
      <Link href="/" className={styles.back}>
        ← Your firms
      </Link>
      <div className={styles.headerRow}>
        <header className={styles.header}>
          <p className={styles.muted}>{firm.firmName}</p>
          <h1 className={styles.title}>{isOffice ? "Jobs" : "Your jobs"}</h1>
        </header>
        {isOffice && (
          <Link href={`/firms/${firmId}/jobs/new`} className={styles.linkButton}>
            New job
          </Link>
        )}
      </div>

      {query.msg === "job-deleted" && (
        <Flag kind="ok" role="status">
          Job deleted, along with its material list and documents.
        </Flag>
      )}

      <section className={styles.card}>
        {jobs.length === 0 ? (
          <p className={styles.muted}>
            {isOffice ? "No jobs yet. Create the first one." : "No jobs are assigned to you yet."}
          </p>
        ) : (
          <ul className={styles.list}>
            {jobs.map((job) => (
              <li key={job.id} className={styles.row}>
                <div className={styles.who}>
                  <Link href={`/firms/${firmId}/jobs/${job.id}`} className={styles.name}>
                    {job.address}
                  </Link>
                  <span className={styles.muted}>
                    {job.clientName}
                    {job.jobNumber ? ` · Job ${job.jobNumber}` : ""} · {JOB_TYPE_LABEL[job.jobType]} ·{" "}
                    {job.state}
                  </span>
                </div>
                <span className={styles.badge}>{JOB_STATUS_LABEL[job.status]}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
