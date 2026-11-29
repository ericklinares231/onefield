import Link from "next/link";
import { Flag } from "@/components/flag";
import { LocalTime } from "@/components/local-time";
import styles from "@/components/ui.module.css";
import type { Minimums } from "@/lib/checks/minimums";
import { requireFirmRole } from "@/lib/db/memberships";
import { listMinimumVersions } from "@/lib/db/minimums";
import { requireUser } from "@/lib/db/session";
import { saveMinimums } from "./actions";

const FIELDS: { key: keyof Minimums; label: string }[] = [
  { key: "prepBackground", label: "Background samples on a prep-work day (per work area)" },
  { key: "abatementArea", label: "Area samples outside the containment on an abatement day (per work area, AB or EV)" },
  { key: "clearanceUnder1500", label: "Final clearance samples, containment under 1,500 SF" },
  { key: "clearanceUnder5000", label: "Final clearance samples, containment under 5,000 SF" },
  { key: "clearance5000Up", label: "Final clearance samples, containment 5,000 SF and up" },
  { key: "excursionPerPersonal", label: "Excursion samples per worker with a personal sample (checked once worker records are built)" },
];

/** The firm's sampling minimums (admins): the numbers now, a form to change them, and every past version. */
export default async function MinimumsPage({ params, searchParams }: PageProps<"/firms/[firmId]/minimums">) {
  const { firmId } = await params;
  const query = await searchParams;
  const user = await requireUser();
  const firm = await requireFirmRole(user.id, firmId, ["admin"]);
  const versions = await listMinimumVersions(firmId);
  const current = versions[versions.length - 1] ?? null;
  const save = saveMinimums.bind(null, firmId);

  return (
    <main className={styles.page}>
      <Link href="/" className={styles.back}>
        ← Your firms
      </Link>
      <header className={styles.header}>
        <p className={styles.muted}>{firm.firmName}</p>
        <h1 className={styles.title}>Sampling minimums</h1>
      </header>
      {query.msg === "saved" && (
        <Flag kind="ok" role="status">
          Saved. Visits that start from now on are checked against these numbers; earlier visits keep the numbers they started with.
        </Flag>
      )}
      {query.msg === "bad" && (
        <Flag kind="fix">Not saved. Every box needs a whole number from 0 to 20, and each final clearance at least 1. Excursion samples: 5 at most.</Flag>
      )}
      {!current && <Flag kind="review">This firm has no sampling minimums yet. Save them below.</Flag>}

      <section className={`${styles.card} ${styles.stack}`}>
        <h2 className={styles.h2}>Minimums for new visits</h2>
        <p className={styles.muted}>
          The app only flags shortfalls; nothing is blocked. The IH can change a minimum on site for one day or the rest of a job, with a reason.
        </p>
        <form action={save} className={styles.stack}>
          {FIELDS.map((f) => (
            <div key={f.key} className={styles.stack}>
              <label htmlFor={f.key} className={styles.label}>
                {f.label}
              </label>
              <input id={f.key} name={f.key} inputMode="numeric" required defaultValue={current ? String(current[f.key]) : ""} className={styles.input} />
            </div>
          ))}
          <button type="submit" className={styles.primary}>
            Save new minimums
          </button>
        </form>
      </section>

      <section className={`${styles.card} ${styles.stack}`}>
        <h2 className={styles.h2}>History</h2>
        <ul className={styles.list}>
          {[...versions].reverse().map((v) => (
            <li key={v.id} className={styles.itemCard}>
              <span>
                From <LocalTime iso={v.savedAt} withDate />: {v.by ?? "starting defaults (the pilot firm's IH, Nov 28, 2026)"}
              </span>
              <span className={styles.muted}>
                Prep {v.prepBackground} BG · abatement {v.abatementArea} area · clearance {v.clearanceUnder1500}/{v.clearanceUnder5000}/{v.clearance5000Up} · excursion{" "}
                {v.excursionPerPersonal} per worker
              </span>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
