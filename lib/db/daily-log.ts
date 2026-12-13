import "server-only";
// Gathers everything a visit's Daily Log and Data Sheet are built from, with the user's own
// client (row-level security decides: the firm's office, or the tech whose
// visit it is). The log needs the visit checked out and its visit details
// (date, address and time zone); without them it says what's missing.
import { buildDailyLog, type DailyLog } from "@/lib/reports/daily-log";
import { buildDataSheet, type DataSheet } from "@/lib/reports/data-sheet";
import { newestCounts } from "@/lib/calc/sample-result";
import { getJob } from "./jobs";
import { listMaterials } from "./materials";
import { listVisitMorningSetup } from "./morning-setup";
import { listSampleTypes, listVisitCounts, listVisitSamples } from "./samples";
import { getVisitDetails } from "./visit-details";
import { listVisitScopes } from "./visit-scope";
import { getVisit, listVisitLog } from "./visits";

export type DailyLogResult = { ok: true; log: DailyLog; sheet: DataSheet; reportDate: string; utcOffsetMinutes: number } | { ok: false; problem: string } | null;

/** The visit's Daily Log; null when the job or visit isn't found for this person. */
export async function loadDailyLog(firmId: string, jobId: string, visitId: string): Promise<DailyLogResult> {
  const [job, visit] = await Promise.all([getJob(firmId, jobId), getVisit(firmId, jobId, visitId)]);
  if (!job || !visit) return null;
  if (!visit.checkedOutAt) return { ok: false, problem: "The daily log is made after check-out." };
  const [versions, setups, scopes, materials, samples, lines, counts, sampleTypes] = await Promise.all([
    getVisitDetails(firmId, visitId),
    listVisitMorningSetup(firmId, visitId),
    listVisitScopes(firmId, visitId),
    listMaterials(firmId, jobId),
    listVisitSamples(firmId, visitId),
    listVisitLog(firmId, visitId),
    listVisitCounts(firmId, visitId),
    listSampleTypes(firmId, { includeInactive: true }),
  ]);
  const details = versions.at(-1);
  if (!details) return { ok: false, problem: "Fill in the visit details first: the daily log needs the date, the address and the time zone from them." };
  const log = buildDailyLog({
    clientName: job.clientName,
    address: details.address,
    reportDate: details.reportDate,
    utcOffsetMinutes: details.utcOffsetMinutes,
    ih: visit.fullName,
    onSite: { from: details.from, to: details.to },
    visit,
    setups,
    scopes,
    materials,
    samples,
    lines,
  });
  if (log.problems.length) return { ok: false, problem: `The daily log can't be made yet:\n${log.problems.map((p) => `- ${p}`).join("\n")}` };
  const sheet = buildDataSheet({ header: log.header, samples, counts: newestCounts(counts), sampleTypes });
  return { ok: true, log, sheet, reportDate: details.reportDate, utcOffsetMinutes: details.utcOffsetMinutes };
}
