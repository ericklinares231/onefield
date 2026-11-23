import Link from "next/link";
import { notFound } from "next/navigation";
import { LocalTime } from "@/components/local-time";
import styles from "@/components/ui.module.css";
import { listAssignments } from "@/lib/db/job-people";
import { getJob } from "@/lib/db/jobs";
import { requireFirmRole } from "@/lib/db/memberships";
import { listVisitMorningSetup } from "@/lib/db/morning-setup";
import { requireUser } from "@/lib/db/session";
import { getMyOpenVisit, listVisitLog } from "@/lib/db/visits";
import { CheckInButton } from "./check-in-button";
import { CheckOutForm } from "./checkout-form";
import { NoteForm } from "./note-form";

/** The tech's screen for today's visit: check in, add to the log, check out. */
export default async function VisitPage({ params }: PageProps<"/firms/[firmId]/jobs/[jobId]/visit">) {
  const { firmId, jobId } = await params;
  const user = await requireUser();
  await requireFirmRole(user.id, firmId, ["admin", "reviewer", "tech"]);
  const job = await getJob(firmId, jobId);
  if (!job) notFound();

  const [open, assigned] = await Promise.all([getMyOpenVisit(user.id), listAssignments(firmId, jobId)]);
  const isAssigned = assigned.some((a) => a.userId === user.id);
  const hereVisit = open && open.jobId === jobId ? open : null;
  const [lines, setups] = hereVisit
    ? await Promise.all([listVisitLog(firmId, hereVisit.id), listVisitMorningSetup(firmId, hereVisit.id)])
    : [[], []];

  return (
    <main className={styles.page}>
      <Link href={`/firms/${firmId}/jobs/${jobId}`} className={styles.back}>
        ← Job
      </Link>
      <header className={styles.header}>
        <p className={styles.muted}>{job.clientName}</p>
        <h1 className={styles.title}>{job.address}</h1>
      </header>

      {!hereVisit && open && (
        <p className={styles.warn}>
          You&apos;re still checked in at {open.jobAddress} (since <LocalTime iso={open.checkedInAt} withDate />).{" "}
          <Link href={`/firms/${open.firmId}/jobs/${open.jobId}/visit`}>Go there to check out</Link> before checking in
          here.
        </p>
      )}

      {!hereVisit && !open && !isAssigned && (
        <p className={styles.warn}>You&apos;re not assigned to this job, so you can&apos;t check in here.</p>
      )}
      {!hereVisit && !open && isAssigned && job.status === "complete" && (
        <p className={styles.warn}>This job is marked complete, so it doesn&apos;t take new visits.</p>
      )}
      {!hereVisit && !open && isAssigned && job.status !== "complete" && (
        <section className={`${styles.card} ${styles.stack}`}>
          <p style={{ margin: 0 }}>Tap when you arrive on site. The time you tap is your arrival time.</p>
          <CheckInButton firmId={firmId} jobId={jobId} />
        </section>
      )}

      {hereVisit && (
        <>
          <section className={`${styles.card} ${styles.stack}`}>
            <h2 className={styles.h2}>Morning setup</h2>
            {setups.length === 0 ? (
              <p style={{ margin: 0 }}>Supervisor briefing, pre-work inspection and manometer, before work starts.</p>
            ) : (
              <ul className={styles.list}>
                {setups.map((s) => (
                  <li key={s.briefing.id} className={styles.row}>
                    <span className={styles.name}>{s.briefing.workArea}</span>
                    <span className={s.inspection ? styles.badge : styles.muted}>
                      {!s.inspection
                        ? "Briefing done · inspection to do"
                        : s.inspection.workAuthorized
                          ? "Work authorized"
                          : "Inspected · not authorized yet"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <Link href={`/firms/${firmId}/jobs/${jobId}/visit/setup`} className={styles.linkButton}>
              {setups.length === 0 ? "Start morning setup" : "Open morning setup"}
            </Link>
          </section>
          <section className={`${styles.card} ${styles.stack}`}>
            <h2 className={styles.h2}>Today&apos;s visit</h2>
            <p style={{ margin: 0 }}>
              Checked in at <strong><LocalTime iso={hereVisit.checkedInAt} /></strong>
            </p>
            {lines.length === 0 ? (
              <p className={styles.muted}>Nothing in the log yet.</p>
            ) : (
              <ul className={styles.list}>
                {lines.map((l) => (
                  <li key={l.id} className={styles.row} style={{ alignItems: "flex-start" }}>
                    <strong style={{ minWidth: 72 }}>
                      <LocalTime iso={l.at} />
                    </strong>
                    <div className={styles.who}>
                      <span style={{ whiteSpace: "pre-wrap" }}>{l.body}</span>
                      {l.enteredLater && <span className={styles.muted}>Entered later: {l.laterReason}</span>}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <NoteForm firmId={firmId} visitId={hereVisit.id} />
          <CheckOutForm firmId={firmId} jobId={jobId} visitId={hereVisit.id} />
        </>
      )}
    </main>
  );
}
