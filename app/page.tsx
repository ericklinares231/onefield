import Link from "next/link";
import { JOB_TYPE_LABEL, ROLE_LABEL } from "@/components/labels";
import { claimMyInvitations } from "@/lib/db/invitations";
import { listMyAssignedJobs } from "@/lib/db/jobs";
import { listMyFirms } from "@/lib/db/memberships";
import { requireUser } from "@/lib/db/session";
import styles from "./home.module.css";

export default async function HomePage() {
  const user = await requireUser();
  // Someone already signed in may have been invited since: accept it now.
  await claimMyInvitations();
  const [firms, myJobs] = await Promise.all([listMyFirms(user.id), listMyAssignedJobs(user.id)]);
  const firmName = new Map(firms.map((f) => [f.firmId, f.firmName]));
  const openJobs = myJobs.filter((j) => j.status !== "complete" && firmName.has(j.firmId));

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <span className={styles.brand}>OneField</span>
        <form action="/auth/signout" method="post">
          <button type="submit" className={styles.signOut}>
            Sign out
          </button>
        </form>
      </header>

      <p className={styles.muted}>Signed in as {user.email}</p>

      {openJobs.length > 0 && (
        <section className={styles.section}>
          <h1 className={styles.title}>Your jobs</h1>
          <ul className={styles.list}>
            {openJobs.map((job) => (
              <li key={job.id}>
                <Link href={`/firms/${job.firmId}/jobs/${job.id}`} className={styles.jobCard}>
                  <span className={styles.jobType}>
                    {JOB_TYPE_LABEL[job.jobType]} · {job.state}
                  </span>
                  <span className={styles.firmName}>{job.address}</span>
                  <span className={styles.muted}>
                    {job.clientName} · for {firmName.get(job.firmId)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className={styles.section}>
        <h2 className={styles.subtitle}>Your firms</h2>

        {firms.length === 0 ? (
          <p className={styles.notice}>
            You don&apos;t belong to a firm yet. Ask your firm&apos;s admin to add you.
          </p>
        ) : (
          <ul className={styles.list}>
            {firms.map((firm) => (
              <li key={firm.firmId} className={styles.item}>
                <div className={styles.firmInfo}>
                  <span className={styles.firmName}>{firm.firmName}</span>
                  <span className={styles.role}>{ROLE_LABEL[firm.role]}</span>
                </div>
                <div className={styles.firmInfo}>
                  <Link href={`/firms/${firm.firmId}/jobs`} className={styles.teamLink}>
                    Jobs
                  </Link>
                  {firm.role === "admin" && (
                    <>
                      <Link href={`/firms/${firm.firmId}/team`} className={styles.teamLink}>
                        Team
                      </Link>
                      <Link href={`/firms/${firm.firmId}/saves`} className={styles.teamLink}>
                        Save report
                      </Link>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
