"use server";

import { notFound, redirect } from "next/navigation";
import { assignToJob, unassignFromJob } from "@/lib/db/job-people";
import { cancelJob, deleteJob, getJob, setJobStatus, updateJobNotices } from "@/lib/db/jobs";
import { readQuantity } from "@/lib/checks/quantity";
import { addMaterial, confirmMaterial, deleteMaterial, isCategory, setMaterialWorkArea } from "@/lib/db/materials";
import { requireFirmRole } from "@/lib/db/memberships";
import { RESIDENTIAL, readNoticesChoice } from "@/lib/checks/notices";
import { requireUser } from "@/lib/db/session";
import { listJobVisits } from "@/lib/db/visits";

// Every action checks the signed-in person's role in this firm first; the
// database's security rules check again.

function text(formData: FormData, name: string): string {
  return String(formData.get(name) ?? "").trim();
}

function back(firmId: string, jobId: string, msg: string): never {
  redirect(`/firms/${firmId}/jobs/${jobId}?msg=${msg}`);
}

async function requireOffice(firmId: string) {
  const user = await requireUser();
  await requireFirmRole(user.id, firmId, ["admin", "reviewer"]);
  return user;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export async function saveNotices(firmId: string, jobId: string, formData: FormData) {
  await requireOffice(firmId);
  const neshap = text(formData, "neshapNoticeDate");
  const doli = text(formData, "doliNoticeDate");
  const permits = text(formData, "permitNumbers");
  if ((neshap && !DATE.test(neshap)) || (doli && !DATE.test(doli))) back(firmId, jobId, "bad-date");
  const choice = readNoticesChoice({
    needed: text(formData, "noticesNeeded"),
    reason: text(formData, "notNeededReason"),
    other: text(formData, "notNeededOther"),
  });
  if ("problem" in choice) back(firmId, jobId, `notices-${choice.problem}`);
  // "Not needed": what's already saved stays exactly as it was for the hidden
  // boxes (nothing typed there counts). The DOLI date box stays in use unless
  // the reason is Residential, because DOLI still applies otherwise.
  const saved = choice.notNeeded ? await getJob(firmId, jobId) : null;
  if (choice.notNeeded && !saved) notFound();
  const doliHidden = choice.notNeeded === RESIDENTIAL;
  await updateJobNotices(firmId, jobId, {
    neshapNoticeDate: saved ? saved.neshapNoticeDate : neshap || null,
    doliNoticeDate: saved && doliHidden ? saved.doliNoticeDate : doli || null,
    permitNumbers: saved ? saved.permitNumbers : permits || null,
    noticesNotNeeded: choice.notNeeded,
  });
  back(firmId, jobId, "notices-saved");
}

export async function changeStatus(firmId: string, jobId: string, formData: FormData) {
  await requireOffice(firmId);
  const job = await getJob(firmId, jobId);
  if (!job) notFound();
  // A cancelled job changes only through Restore (admins), which keeps the record honest.
  if (job.status === "cancelled") back(firmId, jobId, "cancelled-locked");
  const status = text(formData, "status");
  if (status !== "setup" && status !== "active" && status !== "complete") back(firmId, jobId, "bad-status");
  await setJobStatus(firmId, jobId, status);
  back(firmId, jobId, "status-saved");
}

export async function assignTech(firmId: string, jobId: string, formData: FormData) {
  await requireOffice(firmId);
  const userId = text(formData, "userId");
  if (!userId) back(firmId, jobId, "pick-tech");
  const result = await assignToJob(firmId, jobId, userId);
  back(firmId, jobId, result === "already" ? "already-assigned" : "assigned");
}

export async function unassignTech(firmId: string, jobId: string, formData: FormData) {
  await requireOffice(firmId);
  await unassignFromJob(firmId, jobId, text(formData, "userId"));
  back(firmId, jobId, "unassigned");
}

/**
 * The office adds a row to the material list. (Techs add rows on site through
 * morning setup, which saves through field-save.ts: the one way they do it.)
 */
export async function addMaterialAction(firmId: string, jobId: string, formData: FormData) {
  await requireOffice(firmId);
  if (!(await getJob(firmId, jobId))) back(firmId, jobId, "not-found");

  const workArea = text(formData, "workArea");
  const material = text(formData, "material");
  const category = text(formData, "category");
  if (!workArea || !material) back(firmId, jobId, "material-missing");
  const parsedCategory = !category ? null : isCategory(category) ? category : back(firmId, jobId, "bad-category");
  // A quantity needs a unit and a unit needs a quantity: never guess either.
  const qty = readQuantity(text(formData, "quantity"), text(formData, "unit"));
  if (!qty.ok) back(firmId, jobId, "bad-quantity");

  await addMaterial(firmId, jobId, {
    workArea,
    material,
    asbestosContent: text(formData, "asbestosContent") || null,
    category: parsedCategory,
    locations: text(formData, "locations") || null,
    quantity: qty.quantity,
    unit: qty.unit,
    source: "inspection_report",
    sourceDetail: text(formData, "sourceDetail") || null,
  });
  back(firmId, jobId, "material-added");
}

export async function confirmMaterialAction(firmId: string, jobId: string, formData: FormData) {
  const user = await requireOffice(firmId);
  const result = await confirmMaterial(firmId, text(formData, "materialId"), user.id);
  back(firmId, jobId, result === "confirmed" ? "confirmed" : "needs-work-area");
}

export async function setWorkAreaAction(firmId: string, jobId: string, formData: FormData) {
  await requireOffice(firmId);
  const workArea = text(formData, "workArea").slice(0, 200);
  if (!workArea) back(firmId, jobId, "work-area-missing");
  await setMaterialWorkArea(firmId, text(formData, "materialId"), workArea);
  back(firmId, jobId, "work-area-saved");
}

export async function deleteMaterialAction(firmId: string, jobId: string, formData: FormData) {
  await requireOffice(firmId);
  const result = await deleteMaterial(firmId, text(formData, "materialId"));
  back(firmId, jobId, result === "deleted" ? "deleted" : "material-in-scope");
}

/** Admins only, and only after typing "delete" to confirm. */
export async function deleteJobAction(firmId: string, jobId: string, formData: FormData) {
  const user = await requireUser();
  await requireFirmRole(user.id, firmId, ["admin"]);
  if (text(formData, "confirm").toLowerCase() !== "delete") back(firmId, jobId, "type-delete");
  if ((await deleteJob(firmId, jobId)) === "has-visits") back(firmId, jobId, "has-visits");
  redirect(`/firms/${firmId}/jobs?msg=job-deleted`);
}

/** Admins: cancel a job that has field work (it can't be deleted). Its records stay. */
export async function cancelJobAction(firmId: string, jobId: string, formData: FormData) {
  const user = await requireUser();
  await requireFirmRole(user.id, firmId, ["admin"]);
  const reason = text(formData, "reason").replace(/\s+/g, " ").trim();
  if (!reason) back(firmId, jobId, "cancel-reason");
  if (reason.length > 300) back(firmId, jobId, "cancel-reason-long");
  const [job, visits] = await Promise.all([getJob(firmId, jobId), listJobVisits(firmId, jobId)]);
  if (!job) notFound();
  if (job.status === "cancelled") back(firmId, jobId, "cancelled");
  // A job with no visits is deleted instead; a complete job stays complete.
  if (visits.length === 0 || job.status === "complete") back(firmId, jobId, "cancel-not-allowed");
  if (visits.some((v) => !v.checkedOutAt)) back(firmId, jobId, "cancel-open-visit");
  await cancelJob(firmId, jobId, reason);
  back(firmId, jobId, "cancelled");
}

/** Admins: put a cancelled job back to Active. */
export async function restoreJobAction(firmId: string, jobId: string) {
  const user = await requireUser();
  await requireFirmRole(user.id, firmId, ["admin"]);
  const job = await getJob(firmId, jobId);
  if (!job) notFound();
  if (job.status !== "cancelled") back(firmId, jobId, "status-saved");
  await setJobStatus(firmId, jobId, "active");
  back(firmId, jobId, "restored");
}
