// The visit details (date, address, on site, lunch, total hours with the
// working, mileage, expenses, employee), what the reviewer should notice, and
// every edit. Date and address print on the daily log; lunch, hours, mileage
// and expenses stay in the app (owner, 2026-12-12).
import Link from "next/link";
import { Flag } from "@/components/flag";
import { LocalTime } from "@/components/local-time";
import f from "@/components/field.module.css";
import styles from "@/components/ui.module.css";
import { describeHours, detailChanges, detailFlags } from "@/lib/checks/visit-details";
import type { DetailsVersion } from "@/lib/db/visit-details";
import type { VisitSummary } from "@/lib/db/visits";

const money = (n: number) => (n === 0 ? "None" : `$${n.toFixed(2)}`);
const dateText = (ymd: string) =>
  new Date(`${ymd}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });

export function DayHeader(props: { visit: VisitSummary; jobAddress: string; versions: DetailsVersion[]; editHref: string | null }) {
  const { visit, versions, editHref } = props;
  const d = versions.at(-1);
  if (!d) {
    if (!visit.checkedOutAt) return null;
    return (
      <section id="details" className={`${styles.card} ${styles.stack}`}>
        <Flag kind="review">
          <strong>Visit details missing.</strong> The daily log needs them (date, address), and the office uses the hours, lunch, mileage and expenses.
        </Flag>
        {editHref && (
          <Link href={editHref} className={`${styles.primary} ${f.buttonLink}`}>
            Fill in visit details
          </Link>
        )}
      </section>
    );
  }
  const rows: [string, string][] = [
    ["Date", dateText(d.reportDate)],
    ["Job address", d.address],
    ["On site", `${d.from} to ${d.to}`],
    ["Lunch", d.lunch === 0 ? "No lunch" : `${d.lunch} min`],
    ["Total hours", describeHours(d.from, d.to, d.lunch)],
    ["Mileage", d.mileage === 0 ? "None" : `${d.mileage} mi`],
    ["Expenses", money(d.expenses)],
    ["Employee", visit.who],
  ];
  const flags = detailFlags(d, visit, props.jobAddress);
  return (
    <section id="details" className={`${styles.card} ${styles.stack}`}>
      <h2 className={styles.h2}>Visit details</h2>
      <table className={styles.table}>
        <tbody>
          {rows.map(([k, v]) => (
            <tr key={k}>
              <th scope="row" className={f.rowLabel}>{k}</th>
              <td>{k === "Total hours" ? <strong>{v}</strong> : v}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {flags.map((f) => (
        <Flag key={f} kind="review">
          {f}
        </Flag>
      ))}
      {versions.slice(1).map((v, i) => (
        <Flag key={v.id} kind="info">
          Edited <LocalTime iso={v.savedAt} withDate />: {detailChanges(versions[i], v).join("; ") || "no change"}
        </Flag>
      ))}
      {editHref && (
        <Link href={editHref} className={`${styles.secondary} ${f.buttonLink}`}>
          Edit visit details
        </Link>
      )}
    </section>
  );
}
