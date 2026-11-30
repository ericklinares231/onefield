"use server";

import { redirect } from "next/navigation";
import { readDeleteAfter } from "@/lib/checks/worker";
import { requireFirmRole } from "@/lib/db/memberships";
import { requireUser } from "@/lib/db/session";
import { addDataRule } from "@/lib/db/workers";

// Admins only; the database's security rules check it again.
export async function saveDeletionSchedule(firmId: string, formData: FormData): Promise<void> {
  const user = await requireUser();
  await requireFirmRole(user.id, firmId, ["admin"]);
  const read = readDeleteAfter(formData.get("choice"), formData.get("months"));
  if (!read.ok) redirect(`/firms/${firmId}/worker-data?msg=bad`);
  await addDataRule(firmId, read.months);
  redirect(`/firms/${firmId}/worker-data?msg=saved`);
}
