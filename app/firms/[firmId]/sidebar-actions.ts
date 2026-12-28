"use server";
// The desktop sidebar's reads, asked again on every page change (office only).
import { isUuid } from "@/lib/checks/uuid";
import { requireFirmRole } from "@/lib/db/memberships";
import { requireUser } from "@/lib/db/session";
import { mayNeedSigning } from "@/lib/checks/final-sign";
import { jobBreakdown, type JobBreakdown, listSidebarJobs, type SidebarJob } from "@/lib/db/sidebar";
import { finalReportToSign } from "./jobs/[jobId]/report/signing";

export async function loadSidebarJobs(firmId: string): Promise<SidebarJob[]> {
  const user = await requireUser();
  await requireFirmRole(user.id, firmId, ["admin", "reviewer"]);
  return listSidebarJobs(firmId);
}

/**
 * The open job's parts. The final report's dot is the Dashboard's own check
 * (finalReportToSign: the report as it is now against its signed copy), skipped only
 * when it can't need signing (lib/checks/final-sign.ts mayNeedSigning).
 */
export async function loadJobBreakdown(firmId: string, jobId: string): Promise<JobBreakdown | null> {
  const user = await requireUser();
  await requireFirmRole(user.id, firmId, ["admin", "reviewer"]);
  if (!isUuid(jobId)) return null;
  const b = await jobBreakdown(firmId, jobId);
  const r = b.report;
  const toSign = r !== null && mayNeedSigning(r) && (await finalReportToSign(firmId, jobId, r.latestHash)) !== null;
  return { visits: b.visits, report: { exists: b.reportExists, toSign } };
}
