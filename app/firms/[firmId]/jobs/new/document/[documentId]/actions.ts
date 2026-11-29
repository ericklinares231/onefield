"use server";

import { checkNewJob, NEW_JOB_PROBLEM_TEXT } from "@/lib/checks/new-job";
import { createJobFromDocument, getDraftDocument, type ReviewedRow } from "@/lib/db/documents";
import { isCategory, isUnit } from "@/lib/db/materials";
import { requireFirmRole } from "@/lib/db/memberships";
import { requireUser } from "@/lib/db/session";
import { findMaterials, type ExtractedRow } from "@/lib/extract/materials";
import type { ReviewResult, ReviewRowInput, ReviewSubmission } from "./review-types";
import { normalizeAsbestosType } from "@/lib/checks/asbestos-type";

const MAX_TEXT = 500;

function clean(v: string): string | null {
  const t = v.trim().slice(0, MAX_TEXT);
  return t === "" ? null : t;
}

/** Was the row saved exactly as the rules read it? (Work area is the office's call, so it doesn't count.) */
function unchanged(r: ReviewedRow, read: ExtractedRow): boolean {
  return (
    r.material === read.material &&
    r.asbestosContent === read.asbestosContent &&
    r.category === read.category &&
    r.condition === read.condition &&
    r.locations === read.locations &&
    r.quantity === read.quantity &&
    r.unit === read.unit
  );
}

function checkRow(input: ReviewRowInput, read: ExtractedRow): ReviewedRow | string {
  const n = input.index + 1;
  const material = clean(input.material);
  if (!material) return `Row ${n}: enter the material, or untick "Keep".`;
  const category = clean(input.category);
  if (category !== null && !isCategory(category)) return `Row ${n}: choose a category from the list.`;
  const unit = clean(input.unit);
  if (unit !== null && !isUnit(unit)) return `Row ${n}: choose SF, LF or each.`;
  const qText = clean(input.quantity);
  const quantity = qText === null ? null : Number(qText.replace(/,/g, ""));
  if (quantity !== null && !(Number.isFinite(quantity) && quantity > 0)) {
    return `Row ${n}: the quantity must be a number above zero.`;
  }
  if ((quantity === null) !== (unit === null)) return `Row ${n}: a quantity needs a unit, and a unit needs a quantity.`;

  const row: ReviewedRow = {
    material,
    asbestosContent: normalizeAsbestosType(clean(input.asbestosContent)),
    category,
    condition: clean(input.condition),
    locations: clean(input.locations),
    quantity,
    unit,
    workArea: clean(input.workArea),
    sourcePage: read.sourcePage,
    extractedBy: null,
  };
  row.extractedBy = unchanged(row, read) ? "code" : null;
  return row;
}

export async function createJobFromDocumentAction(
  firmId: string,
  documentId: string,
  submission: ReviewSubmission,
): Promise<ReviewResult> {
  const user = await requireUser();
  await requireFirmRole(user.id, firmId, ["admin", "reviewer"]);

  const doc = await getDraftDocument(firmId, documentId);
  if (!doc) return { error: "This document was already used for a job, or it no longer exists." };

  const checked = checkNewJob(submission.job);
  if ("problem" in checked) return { error: NEW_JOB_PROBLEM_TEXT[checked.problem] };

  // Read the document again on the server, so the page numbers and the
  // "read by code" label can't come from the browser.
  const read = findMaterials(doc.pages);
  const rows: ReviewedRow[] = [];
  const seen = new Set<number>();
  for (const input of submission.rows) {
    if (!Number.isInteger(input.index) || input.index < 0 || input.index >= read.length || seen.has(input.index)) {
      return { error: "The material list was changed in an unexpected way. Reload the page and try again." };
    }
    seen.add(input.index);
    if (!input.keep) continue;
    const row = checkRow(input, read[input.index]);
    if (typeof row === "string") return { error: row };
    rows.push(row);
  }

  try {
    const jobId = await createJobFromDocument(firmId, documentId, checked.job, rows);
    return { jobId };
  } catch {
    return { error: "Not saved. Check your connection and tap Create job again. Nothing was lost." };
  }
}
