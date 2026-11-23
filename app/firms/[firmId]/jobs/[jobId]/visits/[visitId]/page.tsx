import Link from "next/link";
import { notFound } from "next/navigation";
import { LocalTime } from "@/components/local-time";
import styles from "@/components/ui.module.css";
import { getJob } from "@/lib/db/jobs";
import { requireFirmRole } from "@/lib/db/memberships";
import { requireUser } from "@/lib/db/session";
import { getVisit, listVisitLog } from "@/lib/db/visits";

/** One visit's log, read-only (office sees any; a tech sees their own). */
export default async function VisitLogPage({ params }: PageProps<"/firms/[firmId]/jobs/[jobId]/visits/[visitId]">) {
  const { firmId, jobId, visitId } = await params;
  const user = await requireUser();
  await requireFirmRole(user.id, firmId, ["admin", "reviewer", "tech"]);
  const [job, visit] = await Promise.all([getJob(firmId, jobId), getVisit(firmId, jobId, visitId)]);
  if (!job || !visit) notFound();
  const lines = await listVisitLog(firmId, visitId);

  return (
    <main className={styles.page}>
      <Link href={`/firms/${firmId}/jobs/${jobId}`} className={styles.back}>
        ← Job
      </Link>
      <header className={styles.header}>
        <p className={styles.muted}>{job.address}</p>
        <h1 className={styles.title}>
          Visit on <LocalTime iso={visit.checkedInAt} withDate />
        </h1>
        <p className={styles.muted}>{visit.who}</p>
      </header>
      <section className={styles.card}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Time</th>
              <th>Activity / observation</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><LocalTime iso={visit.checkedInAt} /></td>
              <td>Checked in on site.</td>
            </tr>
            {lines.map((l) => (
              <tr key={l.id}>
                <td><LocalTime iso={l.at} /></td>
                <td>
                  <span style={{ whiteSpace: "pre-wrap" }}>{l.body}</span>
                  {l.enteredLater && (
                    <div className={styles.flagWarn} style={{ marginTop: 4 }}>
                      Entered later (saved <LocalTime iso={l.savedAt} />): {l.laterReason}
                    </div>
                  )}
                </td>
              </tr>
            ))}
            {visit.checkedOutAt && (
              <tr>
                <td><LocalTime iso={visit.checkedOutAt} /></td>
                <td>
                  Checked out.
                  {visit.checkoutEnteredLater && (
                    <div className={styles.flagWarn} style={{ marginTop: 4 }}>
                      Check-out time entered later: {visit.checkoutReason}
                    </div>
                  )}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>
    </main>
  );
}
