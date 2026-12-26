import Link from "next/link";
import { LocalTime } from "@/components/local-time";
import styles from "@/components/ui.module.css";
import { requireFirmRole } from "@/lib/db/memberships";
import { listSaveAttempts } from "@/lib/db/save-attempts";
import { requireUser } from "@/lib/db/session";

const ACTION_LABEL: Record<string, string> = {
  "check-in": "Check in",
  "add-note": "Log entry",
  "check-out": "Check out",
};

/** Admins: how often field saves fail, to decide whether offline mode is needed. */
export default async function SaveReportPage({ params, searchParams }: PageProps<"/firms/[firmId]/saves">) {
  const { from } = await searchParams;
  const { firmId } = await params;
  const user = await requireUser();
  const firm = await requireFirmRole(user.id, firmId, ["admin"]);
  const attempts = await listSaveAttempts(firmId);
  const failed = attempts.filter((a) => !a.ok);
  const offline = failed.filter((a) => a.deviceOnline === false).length;
  const rate = attempts.length ? Math.round((failed.length / attempts.length) * 1000) / 10 : 0;

  return (
    <main className={styles.page}>
      <Link href={from === "dashboard" ? `/firms/${firmId}` : "/"} className={styles.back}>
        ← {from === "dashboard" ? "Dashboard" : "Home"}
      </Link>
      <header className={styles.header}>
        <p className={styles.muted}>{firm.firmName}</p>
        <h1 className={styles.title}>Field save report</h1>
      </header>
      <section className={`${styles.card} ${styles.stack}`}>
        <p style={{ margin: 0 }}>
          Last {attempts.length} field saves: <strong>{failed.length} failed</strong> ({rate}%), {offline} of them while
          the phone said it was offline.
        </p>
        <p className={styles.muted}>
          A failed save stays on the tech&apos;s screen until they retry, so nothing is lost. Failures that never
          reached the server are reported here with the tech&apos;s next save that worked.
        </p>
      </section>
      <section className={styles.card}>
        <h2 className={styles.h2}>Failed saves</h2>
        {failed.length === 0 ? (
          <p className={styles.muted}>None so far.</p>
        ) : (
          <div className={styles.scroll}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>When</th>
                  <th>Who</th>
                  <th>What</th>
                  <th>Phone online?</th>
                  <th>Reason</th>
                </tr>
              </thead>
              <tbody>
                {failed.map((a) => (
                  <tr key={a.id}>
                    <td><LocalTime iso={a.triedAt} withDate /></td>
                    <td>{a.who}</td>
                    <td>{ACTION_LABEL[a.action] ?? a.action}</td>
                    <td>{a.deviceOnline === null ? "Unknown" : a.deviceOnline ? "Yes" : "No"}</td>
                    <td className={styles.muted}>{a.error}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
