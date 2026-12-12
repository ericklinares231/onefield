import "server-only";
// The sampling shortfalls of recently checked-out visits, for the dashboard's
// "Needs attention". Loads with the same readers the visit page uses and words
// them with the same check as check-out (visitMinimums + visitShortfallLines), so
// they agree. Workers appear by initials only. A visit that can't be checked is
// listed as such; it never takes the dashboard down.
import type { ShortfallVisit } from "@/lib/checks/dashboard";
import { visitMinimums, visitShortfallLines } from "@/lib/checks/visit-minimums";
import type { FirmVisit } from "./dashboard";
import { listJobActivities, listJobMinimumChanges, listMinimumVersions } from "./minimums";
import { listJobBriefings } from "./morning-setup";
import { listClearanceAreas, listVisitSamples } from "./samples";
import { listJobWorkers } from "./workers";

async function loadJob(firmId: string, jobId: string) {
  const [activities, changes, workers, briefings] = await Promise.all([
    listJobActivities(firmId, jobId),
    listJobMinimumChanges(firmId, jobId),
    listJobWorkers(firmId, jobId),
    listJobBriefings(firmId, jobId),
  ]);
  return { activities, changes, workers, briefings };
}

/** Each visit (already checked out) with its shortfalls, or `error` when it couldn't be checked. */
export async function visitShortfalls(firmId: string, visits: FirmVisit[]): Promise<ShortfallVisit[]> {
  if (visits.length === 0) return [];
  const versions = listMinimumVersions(firmId);
  const jobs = new Map<string, ReturnType<typeof loadJob>>();
  for (const v of visits) if (!jobs.has(v.jobId)) jobs.set(v.jobId, loadJob(firmId, v.jobId));

  return Promise.all(
    visits.map(async (v): Promise<ShortfallVisit> => {
      try {
        const [allVersions, job, samples, sizes] = await Promise.all([versions, jobs.get(v.jobId)!, listVisitSamples(firmId, v.id), listClearanceAreas(firmId, v.id)]);
        const m = visitMinimums({
          visit: v,
          workAreas: job.briefings.filter((b) => b.visitId === v.id).map((b) => b.workArea),
          activities: job.activities,
          samples,
          versions: allVersions,
          sizes,
          changes: job.changes,
          workers: job.workers,
        });
        return { ...v, lines: visitShortfallLines(m) };
      } catch (e) {
        console.error(`Sampling minimums check failed for visit ${v.id}:`, e);
        return { ...v, lines: [], error: true };
      }
    }),
  );
}
