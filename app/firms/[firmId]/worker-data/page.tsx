import Link from "next/link";
import { Flag } from "@/components/flag";
import { LocalTime } from "@/components/local-time";
import styles from "@/components/ui.module.css";
import { requireFirmRole } from "@/lib/db/memberships";
import { requireUser } from "@/lib/db/session";
import { listDataRules, listIdentityViews } from "@/lib/db/workers";
import { saveDeletionSchedule } from "./actions";

const scheduleText = (months: number | null) =>
  months === null ? "Keep worker names and SSN last 4 (nothing is deleted)" : `Delete them ${months} ${months === 1 ? "month" : "months"} after a job is marked complete`;

/** Personal-sample worker data (admins): the deletion schedule and who viewed worker identities. */
export default async function WorkerDataPage({ params, searchParams }: PageProps<"/firms/[firmId]/worker-data">) {
  const { firmId } = await params;
  const query = await searchParams;
  const user = await requireUser();
  const firm = await requireFirmRole(user.id, firmId, ["admin"]);
  const [rules, views] = await Promise.all([listDataRules(firmId), listIdentityViews(firmId)]);
  const current = rules[rules.length - 1] ?? null;
  const save = saveDeletionSchedule.bind(null, firmId);

  return (
    <main className={styles.page}>
      <Link href="/" className={styles.back}>
        ← Your firms
      </Link>
      <header className={styles.header}>
        <p className={styles.muted}>{firm.firmName}</p>
        <h1 className={styles.title}>Worker data</h1>
      </header>
      {query.msg === "saved" && (
        <Flag kind="ok" role="status">
          Saved. The daily check uses this from now on.
        </Flag>
      )}
      {query.msg === "bad" && <Flag kind="fix">Not saved. Choose keep, or a whole number of months from 1 to 120.</Flag>}

      <section className={`${styles.card} ${styles.stack}`}>
        <h2 className={styles.h2}>When worker names and SSN last 4 are deleted</h2>
        <p className={styles.muted}>
          Names and SSN last 4 from personal samples are stored encrypted; only reviewers and admins can see them. Samples and results are never deleted:
          after deletion a worker shows by initials only.
        </p>
        {current ? (
          <p style={{ margin: 0 }}>
            Now: <strong>{scheduleText(current.deleteAfterMonths)}</strong> (set by {current.by}, <LocalTime iso={current.savedAt} withDate />)
          </p>
        ) : (
          <Flag kind="review">Not set yet, so nothing is deleted. Choose a schedule below.</Flag>
        )}
        <form action={save} className={styles.stack}>
          <label className={styles.choice}>
            <input type="radio" name="choice" value="keep" defaultChecked={current?.deleteAfterMonths === null} /> Keep them (don&apos;t delete)
          </label>
          <label className={styles.choice}>
            <input type="radio" name="choice" value="months" defaultChecked={typeof current?.deleteAfterMonths === "number"} /> Delete them after a number of months
          </label>
          <label htmlFor="months" className={styles.label}>
            Months after the job is marked complete (1 to 120)
          </label>
          <input id="months" name="months" inputMode="numeric" defaultValue={current?.deleteAfterMonths ?? ""} className={styles.input} />
          <button type="submit" className={styles.primary}>
            Save schedule
          </button>
        </form>
        {rules.length > 1 && (
          <ul className={styles.list}>
            {[...rules].reverse().slice(1).map((r) => (
              <li key={r.id} className={styles.muted}>
                Before: {scheduleText(r.deleteAfterMonths)} (set by {r.by}, <LocalTime iso={r.savedAt} withDate />)
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={`${styles.card} ${styles.stack}`}>
        <h2 className={styles.h2}>Who viewed worker names</h2>
        {views.length === 0 ? (
          <p className={styles.muted}>No one yet.</p>
        ) : (
          <ul className={styles.list}>
            {views.map((v) => (
              <li key={v.id}>
                <LocalTime iso={v.viewedAt} withDate />: {v.by} viewed {v.worker}
                {v.jobAddress ? ` (${v.jobAddress})` : ""}
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
