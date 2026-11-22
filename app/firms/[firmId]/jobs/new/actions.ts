"use server";

import { redirect } from "next/navigation";
import { checkNewJob } from "@/lib/checks/new-job";
import { createJob } from "@/lib/db/jobs";
import { requireFirmRole } from "@/lib/db/memberships";
import { requireUser } from "@/lib/db/session";

function text(formData: FormData, name: string): string {
  return String(formData.get(name) ?? "");
}

export async function createJobAction(firmId: string, formData: FormData): Promise<void> {
  const user = await requireUser();
  await requireFirmRole(user.id, firmId, ["admin", "reviewer"]);

  const checked = checkNewJob({
    jobType: text(formData, "jobType"),
    clientName: text(formData, "clientName"),
    jobNumber: text(formData, "jobNumber"),
    address: text(formData, "address"),
    state: text(formData, "state"),
  });
  if ("problem" in checked) redirect(`/firms/${firmId}/jobs/new?error=${checked.problem}`);

  const jobId = await createJob(firmId, checked.job);
  redirect(`/firms/${firmId}/jobs/${jobId}?msg=created`);
}
