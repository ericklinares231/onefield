"use server";
// The desktop sidebar's reads, asked again on every page change (office only).
import { isUuid } from "@/lib/checks/uuid";
import { requireFirmRole } from "@/lib/db/memberships";
import { requireUser } from "@/lib/db/session";
import { jobBreakdown, type JobBreakdown, listSidebarJobs, type SidebarJob } from "@/lib/db/sidebar";

export async function loadSidebarJobs(firmId: string): Promise<SidebarJob[]> {
  const user = await requireUser();
  await requireFirmRole(user.id, firmId, ["admin", "reviewer"]);
  return listSidebarJobs(firmId);
}

export async function loadJobBreakdown(firmId: string, jobId: string): Promise<JobBreakdown | null> {
  const user = await requireUser();
  await requireFirmRole(user.id, firmId, ["admin", "reviewer"]);
  if (!isUuid(jobId)) return null;
  return jobBreakdown(firmId, jobId);
}
