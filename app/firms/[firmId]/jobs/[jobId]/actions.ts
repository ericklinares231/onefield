"use server";

import { redirect } from "next/navigation";
import { TECH_SOURCES } from "@/components/labels";
import { assignToJob, unassignFromJob } from "@/lib/db/job-people";
import { deleteJob, getJob, setJobStatus, updateJobNotices, type JobStatus } from "@/lib/db/jobs";
import {
  addMaterial,
  confirmMaterial,
  deleteMaterial,
  isCategory,
  isUnit,
  setMaterialWorkArea,
} from "@/lib/db/materials";
import { requireFirmRole } from "@/lib/db/memberships";
import { requireUser } from "@/lib/db/session";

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
  await updateJobNotices(firmId, jobId, {
    neshapNoticeDate: neshap || null,
    doliNoticeDate: doli || null,
    permitNumbers: permits || null,
  });
  back(firmId, jobId, "notices-saved");
}

export async function changeStatus(firmId: string, jobId: string, formData: FormData) {
  await requireOffice(firmId);
  const status = text(formData, "status");
  if (status !== "setup" && status !== "active" && status !== "complete") back(firmId, jobId, "bad-status");
  await setJobStatus(firmId, jobId, status as JobStatus);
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

export async function addMaterialAction(firmId: string, jobId: string, formData: FormData) {
  const user = await requireUser();
  const firm = await requireFirmRole(user.id, firmId, ["admin", "reviewer", "tech"]);
  if (!(await getJob(firmId, jobId))) back(firmId, jobId, "not-found");
  const isOffice = firm.role !== "tech";

  const workArea = text(formData, "workArea");
  const material = text(formData, "material");
  const category = text(formData, "category");
  const quantityText = text(formData, "quantity");
  const unit = text(formData, "unit");
  const sourceDetail = text(formData, "sourceDetail");

  if (!workArea || !material) back(firmId, jobId, "material-missing");

  const parsedCategory = !category ? null : isCategory(category) ? category : back(firmId, jobId, "bad-category");

  // A quantity needs a unit and a unit needs a quantity: never guess either.
  let quantity: number | null = null;
  let parsedUnit: "SF" | "LF" | "each" | null = null;
  if (quantityText || unit) {
    quantity = Number(quantityText);
    if (!quantityText || !Number.isFinite(quantity) || quantity <= 0 || !isUnit(unit)) {
      back(firmId, jobId, "bad-quantity");
    }
    parsedUnit = unit;
  }

  // Techs must say where an on-site scope came from.
  if (!isOffice && !(TECH_SOURCES as readonly string[]).includes(sourceDetail)) {
    back(firmId, jobId, "pick-source");
  }

  await addMaterial(firmId, jobId, {
    workArea,
    material,
    asbestosContent: text(formData, "asbestosContent") || null,
    category: parsedCategory,
    locations: text(formData, "locations") || null,
    quantity,
    unit: parsedUnit,
    source: isOffice ? "inspection_report" : "tech_entered",
    sourceDetail: sourceDetail || null,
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
  await deleteMaterial(firmId, text(formData, "materialId"));
  back(firmId, jobId, "deleted");
}

/** Admins only, and only after typing "delete" to confirm. */
export async function deleteJobAction(firmId: string, jobId: string, formData: FormData) {
  const user = await requireUser();
  await requireFirmRole(user.id, firmId, ["admin"]);
  if (text(formData, "confirm").toLowerCase() !== "delete") back(firmId, jobId, "type-delete");
  if ((await deleteJob(firmId, jobId)) === "has-visits") back(firmId, jobId, "has-visits");
  redirect(`/firms/${firmId}/jobs?msg=job-deleted`);
}
