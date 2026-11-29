"use server";

import { redirect } from "next/navigation";
import { type Minimums, readMinimums } from "@/lib/checks/minimums";
import { requireFirmRole } from "@/lib/db/memberships";
import { addMinimumsVersion } from "@/lib/db/minimums";
import { requireUser } from "@/lib/db/session";

// Admins only; the database's security rules check it again.
const KEYS: (keyof Minimums)[] = ["prepBackground", "abatementArea", "clearanceUnder1500", "clearanceUnder5000", "clearance5000Up", "excursionPerPersonal"];

export async function saveMinimums(firmId: string, formData: FormData): Promise<void> {
  const user = await requireUser();
  await requireFirmRole(user.id, firmId, ["admin"]);
  const typed = Object.fromEntries(KEYS.map((k) => [k, String(formData.get(k) ?? "")])) as Record<keyof Minimums, string>;
  const read = readMinimums(typed);
  // A fixed message key, never typed text, goes in the address.
  if (!read.ok) redirect(`/firms/${firmId}/minimums?msg=bad`);
  await addMinimumsVersion(firmId, user.id, read.minimums);
  redirect(`/firms/${firmId}/minimums?msg=saved`);
}
