"use server";

import { redirect } from "next/navigation";
import type { JobType } from "@/lib/checks/job-setup";
import { createJob } from "@/lib/db/jobs";
import { requireFirmRole } from "@/lib/db/memberships";
import { requireUser } from "@/lib/db/session";

function text(formData: FormData, name: string): string {
  return String(formData.get(name) ?? "").trim();
}

export async function createJobAction(firmId: string, formData: FormData): Promise<void> {
  const user = await requireUser();
  await requireFirmRole(user.id, firmId, ["admin", "reviewer"]);

  const jobType = text(formData, "jobType");
  const clientName = text(formData, "clientName");
  const jobNumber = text(formData, "jobNumber");
  const address = text(formData, "address");
  const state = text(formData, "state").toUpperCase();

  const bad = (field: string): never => redirect(`/firms/${firmId}/jobs/new?error=${field}`);
  if (jobType !== "asbestos_monitoring" && jobType !== "mold_assessment") bad("type");
  if (!clientName) bad("client");
  if (!address) bad("address");
  if (!/^[A-Z]{2}$/.test(state)) bad("state");

  const jobId = await createJob(firmId, {
    jobType: jobType as JobType,
    clientName,
    jobNumber: jobNumber || null,
    address,
    state,
  });
  redirect(`/firms/${firmId}/jobs/${jobId}?msg=created`);
}
