import Link from "next/link";
import styles from "@/components/ui.module.css";
import { hoursByTech, weekBefore, weekOf } from "@/lib/calc/hours-by-tech";
import { needsAttention, SHORTFALL_DAYS } from "@/lib/checks/dashboard";
import { checkJobSetup } from "@/lib/checks/job-setup";
import { countFailedSaves, listCheckedOutSince, listFirmVisits, listJobsForSetupChecks } from "@/lib/db/dashboard";
import { visitShortfalls } from "@/lib/db/dashboard-shortfalls";
import { requireFirmRole } from "@/lib/db/memberships";
import { requireUser } from "@/lib/db/session";
import { latestDetailsFor } from "@/lib/db/visit-details";
import { HoursByTech, NeedsAttention, OnSiteNow } from "./dashboard-sections";
import { PickWeek } from "./pick-week";

/** ?week=<a Monday>&tzo=<browser offset, minutes>, set by PickWeek; null until then. */
function readWeek(week: unknown, tzo: unknown): { week: string; tzo: number } | null {
  if (typeof week !== "string" || typeof tzo !== "string" || !/^-?\d{1,3}$/.test(tzo)) return null;
  const offset = Number(tzo);
  if (offset < -840 || offset > 840) return null;
  try {
    return weekOf(week) === week ? { week, tzo: offset } : null;
  } catch {
    return null;
  }
}

// Firm dashboard (office: admins and reviewers). Shows what's true when the
// page is opened; refresh to update (no live updates yet, owner's choice).
export default async function DashboardPage({ params, searchParams }: PageProps<"/firms/[firmId]">) {
  const { firmId } = await params;
  const query = await searchParams;
  const user = await requireUser();
  const firm = await requireFirmRole(user.id, firmId, ["admin", "reviewer"]);

  const now = new Date();
  // This week and last week, Monday to Sunday, from the reader's own date.
  const picked = readWeek(query.week, query.tzo);
  const weeks = picked ? [picked.week, weekBefore(picked.week)] : [];
  // Load from two days before last week's Monday (UTC), so no time zone cuts a visit off.
  const sinceDay = new Date(`${weeks[1] ?? weekBefore(weekOf(now.toISOString().slice(0, 10)))}T00:00:00Z`);
  sinceDay.setUTCDate(sinceDay.getUTCDate() - 2);
  const since = sinceDay.toISOString();
  const sevenDaysAgo = new Date(now.getTime() - 7 * 86_400_000).toISOString();

  const shortfallSince = new Date(now.getTime() - SHORTFALL_DAYS * 86_400_000).toISOString();
  const [visits, jobs, failedSaves, checkedOut] = await Promise.all([
    listFirmVisits(firmId, since),
    listJobsForSetupChecks(firmId),
    firm.role === "admin" ? countFailedSaves(firmId, sevenDaysAgo) : Promise.resolve(null),
    listCheckedOutSince(firmId, shortfallSince),
  ]);
  const [details, short] = await Promise.all([
    latestDetailsFor(
      firmId,
      visits.map((v) => v.id),
    ),
    visitShortfalls(firmId, checkedOut),
  ]);

  const attention = needsAttention(
    {
      visits: visits.map((v) => ({ ...v, hasDetails: details.has(v.id) })),
      shortfalls: short,
      jobs: jobs.map((j) => ({ id: j.id, address: j.address, flags: checkJobSetup(j.input) })),
      failedSaves,
    },
    firmId,
    now,
  );
  const hours = picked
    ? hoursByTech(
        visits.map((v) => ({ ...v, details: details.get(v.id) ?? null })),
        weeks,
        picked.tzo,
      )
    : null;

  return (
    <main className={styles.page}>
      <Link href="/" className={styles.back}>
        ← Your firms
      </Link>
      <div className={styles.headerRow}>
        <header className={styles.header}>
          <p className={styles.muted}>{firm.firmName}</p>
          <h1 className={styles.title}>Dashboard</h1>
        </header>
        <Link href={`/firms/${firmId}/jobs`} className={styles.linkButton}>
          Jobs
        </Link>
      </div>
      <p className={styles.muted}>As of when you opened this page. Refresh to update.</p>

      <OnSiteNow firmId={firmId} visits={visits.filter((v) => !v.checkedOutAt)} now={now} />
      <NeedsAttention items={attention} />
      {hours ? <HoursByTech rows={hours} weeks={weeks} /> : <PickWeek />}
    </main>
  );
}
