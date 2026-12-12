import "server-only";
// The sampling shortfalls of recently checked-out visits, for the dashboard's
// "Needs attention". Loads with the same readers the visit page uses and words
// them with the same check (visitMinimums + shortfalls), so the dashboard, the
// visit page and check-out always agree. Workers appear by initials only.
import { SHORTFALL_DAYS } from "@/lib/checks/dashboard";
import { shortfalls, visitMinimums } from "@/lib/checks/visit-minimums";
import type { FirmVisit } from "./dashboard";
import { listJobActivities, listJobMinimumChanges, listMinimumVersions } from "./minimums";
import { listJobBriefings } from "./morning-setup";
import { listClearanceAreas, listVisitSamples } from "./samples";
import { listJobWorkers } from "./workers";

/** Shortfalls by visit id, for visits checked out in the last SHORTFALL_DAYS days. */
export async function recentVisitShortfalls(firmId: string, visits: FirmVisit[], now: Date): Promise<Map<string, string[]>> {
  const since = now.getTime() - SHORTFALL_DAYS * 86_400_000;
  const recent = visits.filter((v) => v.checkedOutAt !== null && Date.parse(v.checkedOutAt) >= since);
  if (recent.length === 0) return new Map();

  const jobIds = [...new Set(recent.map((v) => v.jobId))];
  const [versions, jobs, perVisit] = await Promise.all([
    listMinimumVersions(firmId),
    Promise.all(
      jobIds.map(async (jobId) => {
        const [activities, changes, workers, briefings] = await Promise.all([
          listJobActivities(firmId, jobId),
          listJobMinimumChanges(firmId, jobId),
          listJobWorkers(firmId, jobId),
          listJobBriefings(firmId, jobId),
        ]);
        return [jobId, { activities, changes, workers, briefings }] as const;
      }),
    ),
    Promise.all(recent.map(async (v) => [v.id, await Promise.all([listVisitSamples(firmId, v.id), listClearanceAreas(firmId, v.id)])] as const)),
  ]);
  const byJob = new Map(jobs);
  const byVisit = new Map(perVisit);

  const out = new Map<string, string[]>();
  for (const v of recent) {
    const job = byJob.get(v.jobId);
    const loaded = byVisit.get(v.id);
    if (!job || !loaded) throw new Error(`Could not load the sampling minimums of visit ${v.id}`);
    const [samples, sizes] = loaded;
    const m = visitMinimums({
      visit: v,
      workAreas: job.briefings.filter((b) => b.visitId === v.id).map((b) => b.workArea),
      activities: job.activities,
      samples,
      versions,
      sizes,
      changes: job.changes,
      workers: job.workers,
    });
    const lines = m.noMinimums ? ["No firm minimums were in place when this visit started."] : shortfalls(m.areas, m.workerLines);
    if (lines.length) out.set(v.id, lines);
  }
  return out;
}
