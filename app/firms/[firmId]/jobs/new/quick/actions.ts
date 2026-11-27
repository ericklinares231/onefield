"use server";
// Creates a quick job from what the office checked on screen: the job, its
// material rows and (if picked) the tech, all or nothing.

import { checkNewJob, NEW_JOB_PROBLEM_TEXT } from "@/lib/checks/new-job";
import { readQuantity } from "@/lib/checks/quantity";
import { checkShortText } from "@/lib/checks/short-text";
import { isUuid } from "@/lib/checks/uuid";
import { createQuickJob, type QuickJobRow } from "@/lib/db/jobs";
import { requireFirmRole } from "@/lib/db/memberships";
import { requireUser } from "@/lib/db/session";
import { MAX_LINE } from "@/lib/extract/one-line";
import type { QuickResult, QuickSubmission } from "./quick-types";

const MAX_ROWS = 30;

export async function createQuickJobAction(firmId: string, s: QuickSubmission): Promise<QuickResult> {
  const user = await requireUser();
  await requireFirmRole(user.id, firmId, ["admin", "reviewer"]);

  const line = typeof s.line === "string" ? s.line.trim().slice(0, MAX_LINE) : "";
  if (!line) return { error: "Type the job in one line first." };

  const checked = checkNewJob(s.job);
  if ("problem" in checked) return { error: NEW_JOB_PROBLEM_TEXT[checked.problem] };

  if (!Array.isArray(s.rows) || s.rows.length > MAX_ROWS) return { error: `Keep it to ${MAX_ROWS} materials or fewer.` };
  const rows: QuickJobRow[] = [];
  for (const [i, r] of s.rows.entries()) {
    const n = i + 1;
    const material = checkShortText(r.material, "the material");
    if (!material.ok) return { error: `Material ${n}: ${material.problem}` };
    const workArea = checkShortText(r.workArea, "the work area (e.g. Exterior, 4th floor)");
    if (!workArea.ok) return { error: `${material.value}: ${workArea.problem}` };
    const location = r.location.trim() ? checkShortText(r.location, "where it is") : null;
    if (location && !location.ok) return { error: `${material.value}: ${location.problem}` };
    const qty = readQuantity(r.quantity, r.unit);
    if (!qty.ok) return { error: `${material.value}: ${qty.problem}` };
    rows.push({ material: material.value, workArea: workArea.value, locations: location?.ok ? location.value : null, quantity: qty.quantity, unit: qty.unit });
  }

  const assign = s.assignUserId ? s.assignUserId : null;
  if (assign !== null && !isUuid(assign)) return { error: "Pick the tech again." };

  try {
    return { jobId: await createQuickJob(firmId, checked.job, rows, line, assign) };
  } catch (e) {
    if (String(e).includes("row-level security")) return { error: "That person can't be assigned to this firm's jobs. Pick someone else, or assign later." };
    return { error: "Not saved. Check your connection and tap Create job again. Nothing was lost." };
  }
}
