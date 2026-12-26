// The three parts of the firm dashboard: who is on site now, what needs
// attention, and hours by person (techs and reviewers who do visits).
// Read-only; each line links to where to act. (Code names still say "tech".)
import Link from "next/link";
import { Flag } from "@/components/flag";
import { LocalTime } from "@/components/local-time";
import styles from "@/components/ui.module.css";
import { hoursText, type TechHours } from "@/lib/calc/hours-by-tech";
import type { Attention } from "@/lib/checks/dashboard";
import type { FirmVisit } from "@/lib/db/dashboard";

/** "5 h 40 min" since a time, worked out when the page is opened. */
function sinceText(iso: string, now: Date): string {
  const minutes = Math.max(0, Math.floor((now.getTime() - new Date(iso).getTime()) / 60_000));
  const h = Math.floor(minutes / 60);
  return h > 0 ? `${h} h ${minutes % 60} min` : `${minutes} min`;
}

/** "Week of Nov 23" for a Monday (YYYY-MM-DD). */
function weekLabel(monday: string): string {
  const d = new Date(`${monday}T00:00:00Z`);
  return `Week of ${d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}`;
}

export function OnSiteNow({ firmId, visits, now }: { firmId: string; visits: FirmVisit[]; now: Date }) {
  return (
    <section className={styles.card}>
      <h2 className={styles.h2}>On site now ({visits.length})</h2>
      {visits.length === 0 ? (
        <p className={styles.muted}>Nobody is checked in right now.</p>
      ) : (
        <ul className={styles.list}>
          {visits.map((v) => (
            <li key={v.id} className={styles.row}>
              <div className={styles.who}>
                <span className={styles.name}>{v.techName}</span>
                <Link href={`/firms/${firmId}/jobs/${v.jobId}`}>{v.jobAddress}</Link>
              </div>
              <span className={styles.muted}>
                In since <LocalTime iso={v.checkedInAt} withDate /> ({sinceText(v.checkedInAt, now)})
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function NeedsAttention({ items }: { items: Attention[] }) {
  return (
    <section className={`${styles.card} ${styles.stack}`}>
      <h2 className={styles.h2}>Needs attention ({items.length})</h2>
      {items.length === 0 ? (
        <Flag kind="ok">Nothing needs attention right now.</Flag>
      ) : (
        items.map((item) => (
          // A plain link (a full page load), so the browser marks and scrolls to the spot it points to.
          <a key={item.key} href={item.href} style={{ textDecoration: "none" }}>
            <Flag kind="review">{item.text}</Flag>
          </a>
        ))
      )}
    </section>
  );
}

export function HoursByTech({ rows, weeks }: { rows: TechHours[]; weeks: string[] }) {
  return (
    <section className={styles.card}>
      <h2 className={styles.h2}>Hours by person</h2>
      <p className={styles.muted} style={{ marginBottom: 8 }}>
        From each visit&apos;s saved details (to − from − lunch). Visits without details aren&apos;t counted or estimated.
      </p>
      {rows.length === 0 ? (
        <p className={styles.muted}>No visits in these two weeks.</p>
      ) : (
        <div className={styles.scroll}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Person</th>
                {weeks.map((w) => (
                  <th key={w}>{weekLabel(w)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.techId}>
                  <td>{r.techName}</td>
                  {weeks.map((w) => {
                    const t = r.weeks[w];
                    if (!t) return <td key={w}>—</td>;
                    return (
                      <td key={w}>
                        {hoursText(t.hours)}
                        {t.withoutDetails > 0 && (
                          <div className={styles.muted}>
                            + {t.withoutDetails} {t.withoutDetails === 1 ? "visit" : "visits"} without details
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
