import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import styles from "@/components/ui.module.css";
import { hoursByTech, weekBefore, weekOf } from "@/lib/calc/hours-by-tech";
import { needsAttention, SHORTFALL_DAYS } from "@/lib/checks/dashboard";
import { checkJobSetup } from "@/lib/checks/job-setup";
import { countFailedSaves, listCancelledJobIds, listCheckedOutSince, listDraftedReportJobs, listFirmVisits, listJobsForSetupChecks, signedVisitIds } from "@/lib/db/dashboard";
import { visitShortfalls } from "@/lib/db/dashboard-shortfalls";
import { requireFirmRole } from "@/lib/db/memberships";
import { requireUser } from "@/lib/db/session";
import { latestDetailsFor } from "@/lib/db/visit-details";
import { loadDailyLog } from "@/lib/db/daily-log";
import { HoursByTech, NeedsAttention, OnSiteNow } from "./dashboard-sections";
import { PickWeek } from "./pick-week";
import { hasFinalReport } from "./jobs/[jobId]/report/context";
import { finalReportToSign } from "./jobs/[jobId]/report/signing";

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

/** The first reason in a "can't be made yet" message, as one short line. */
function firstProblem(problem: string): string {
  const lines = problem.split("\n").map((l) => l.replace(/^- /, "").trim()).filter(Boolean);
  const start = lines.length > 1 && /can't be made yet:$/.test(lines[0]) ? 1 : 0;
  const more = lines.length - start - 1;
  return lines[start] + (more > 0 ? ` (+${more} more)` : "");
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
  // Daily logs to sign: visits checked out in the last 30 days, with visit details, no sign-off yet.
  const signSince = new Date(now.getTime() - 30 * 86_400_000).toISOString();
  const [visits, jobs, failedSaves, allCheckedOut, allRecent, cancelledJobIds, drafted] = await Promise.all([
    listFirmVisits(firmId, since),
    listJobsForSetupChecks(firmId),
    firm.role === "admin" ? countFailedSaves(firmId, sevenDaysAgo) : Promise.resolve(null),
    listCheckedOutSince(firmId, shortfallSince),
    listCheckedOutSince(firmId, signSince),
    listCancelledJobIds(firmId),
    listDraftedReportJobs(firmId),
  ]);
  // A cancelled job's visits aren't checked for Needs attention (its hours still count).
  const checkedOut = allCheckedOut.filter((v) => !cancelledJobIds.has(v.jobId));
  const recent = allRecent.filter((v) => !cancelledJobIds.has(v.jobId));
  const [details, short, recentDetails, signed] = await Promise.all([
    latestDetailsFor(
      firmId,
      visits.map((v) => v.id),
    ),
    visitShortfalls(firmId, checkedOut),
    latestDetailsFor(
      firmId,
      recent.map((v) => v.id),
    ),
    signedVisitIds(
      firmId,
      recent.map((v) => v.id),
    ),
  ]);
  // Only a daily log that can be made can be signed; otherwise say what's stopping it.
  const toSign = await Promise.all(
    recent
      .filter((v) => recentDetails.has(v.id) && !signed.has(v.id))
      .map(async (v) => {
        const log = await loadDailyLog(firmId, v.jobId, v.id);
        const problem = !log ? "the visit wasn't found." : log.ok ? null : firstProblem(log.problem);
        return { ...v, problem };
      }),
  );

  // Final reports with a description written that aren't signed as they are now.
  const finalToSign = (
    await Promise.all(
      drafted
        .filter((r) => hasFinalReport(r.jobType))
        .map(async (r) => {
          try {
            const s = await finalReportToSign(firmId, r.jobId, r.latestHash);
            return s && { jobId: r.jobId, jobAddress: r.jobAddress, ...s };
          } catch (e) {
            unstable_rethrow(e); // sign-in redirects and "not found" aren't check failures
            console.error(`Final report sign check failed for job ${r.jobId}: ${String(e)}`);
            return { jobId: r.jobId, jobAddress: r.jobAddress, changed: false, problem: "it couldn't be checked. Open the report" };
          }
        }),
    )
  ).filter((r) => r !== null);

  const attention = needsAttention(
    {
      visits: visits.map((v) => ({ ...v, hasDetails: details.has(v.id) })),
      shortfalls: short,
      jobs: jobs.map((j) => ({ id: j.id, address: j.address, flags: checkJobSetup(j.input) })),
      failedSaves,
      toSign,
      finalToSign,
      cancelledJobIds,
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
    <main className={`${styles.page} ${styles.wide}`}>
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

      <div className={styles.columns}>
        <div className={styles.side}>
          <OnSiteNow firmId={firmId} visits={visits.filter((v) => !v.checkedOutAt)} now={now} />
        </div>
        <div className={styles.mainColumn}>
          <NeedsAttention items={attention} />
          {hours ? <HoursByTech rows={hours} weeks={weeks} /> : <PickWeek />}
        </div>
      </div>
    </main>
  );
}
