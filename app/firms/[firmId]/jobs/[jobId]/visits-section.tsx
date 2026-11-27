import Link from "next/link";
import { Flag } from "@/components/flag";
import { LocalTime } from "@/components/local-time";
import f from "@/components/field.module.css";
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
  /** The signed-in tech's checked-out visits with no visit details yet. */
  detailsMissing: string[];
};

/** Visits to this job: the tech's way into today's visit, and the list of visits. */
export function VisitsSection({ firmId, jobId, visits, canVisit, hasOpenVisitHere, detailsMissing }: Props) {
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
                {detailsMissing.includes(v.id) && (
                  <>
                    <Flag kind="review">Visit details missing: the daily report header isn&apos;t filled in.</Flag>
                    <Link href={`/firms/${firmId}/jobs/${jobId}/visits/${v.id}/details`} className={`${styles.secondary} ${f.buttonLink}`}>
                      Fill in visit details
                    </Link>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
