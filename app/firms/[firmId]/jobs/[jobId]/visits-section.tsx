import Link from "next/link";
import { LocalTime } from "@/components/local-time";
import styles from "@/components/ui.module.css";
import type { VisitSummary } from "@/lib/db/visits";

type Props = {
  firmId: string;
  jobId: string;
  visits: VisitSummary[];
  /** Is the signed-in person assigned (so they can check in here)? */
  canVisit: boolean;
  /** Does the signed-in person have an open visit on this job? */
  hasOpenVisitHere: boolean;
};

/** Visits to this job: the tech's way into today's visit, and the list of visits. */
export function VisitsSection({ firmId, jobId, visits, canVisit, hasOpenVisitHere }: Props) {
  return (
    <section className={`${styles.card} ${styles.stack}`}>
      <h2 className={styles.h2}>Visits</h2>
      {canVisit && (
        <Link href={`/firms/${firmId}/jobs/${jobId}/visit`} className={styles.linkButton} style={{ minHeight: 52 }}>
          {hasOpenVisitHere ? "Continue today's visit" : "Start today's visit"}
        </Link>
      )}
      {visits.length === 0 ? (
        <p className={styles.muted}>No visits yet.</p>
      ) : (
        <ul className={styles.list}>
          {visits.map((v) => (
            <li key={v.id} className={styles.row}>
              <div className={styles.who}>
                <Link href={`/firms/${firmId}/jobs/${jobId}/visits/${v.id}`} className={styles.name}>
                  <LocalTime iso={v.checkedInAt} withDate />
                  {" – "}
                  {v.checkedOutAt ? <LocalTime iso={v.checkedOutAt} /> : "still on site"}
                </Link>
                <span className={styles.muted}>
                  {v.who} · {v.lineCount} log {v.lineCount === 1 ? "entry" : "entries"}
                  {v.checkoutEnteredLater ? " · check-out time entered later" : ""}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
