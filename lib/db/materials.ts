import "server-only";
import type { MaterialCategory } from "@/lib/checks/job-setup";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type MaterialUnit = "SF" | "LF" | "each";
export type MaterialSource = "inspection_report" | "work_plan" | "other_document" | "tech_entered" | "quick_job";
const SOURCES: MaterialSource[] = ["inspection_report", "work_plan", "other_document", "tech_entered", "quick_job"];

export type Material = {
  id: string;
  /** Can be blank on a row read from a document; required before confirming. */
  workArea: string | null;
  material: string;
  asbestosContent: string | null;
  category: MaterialCategory | null;
  locations: string | null;
  quantity: number | null;
  unit: MaterialUnit | null;
  source: MaterialSource;
  sourceDetail: string | null;
  condition: string | null;
  /** The document and page this row was read from, if any. */
  documentId: string | null;
  sourcePage: number | null;
  /** "code" = exactly as the app's rules read it from the document. */
  extractedBy: "code" | "ai" | null;
  confirmed: boolean;
};

/** A row typed in on the job page by the office. */
export type NewMaterial = {
  workArea: string;
  material: string;
  asbestosContent: string | null;
  category: MaterialCategory | null;
  locations: string | null;
  quantity: number | null;
  unit: MaterialUnit | null;
  source: "inspection_report" | "tech_entered";
  sourceDetail: string | null;
};

const CATEGORIES = ["friable", "category_1", "category_2"] as const;
const UNITS = ["SF", "LF", "each"] as const;

export function isCategory(v: unknown): v is MaterialCategory {
  return typeof v === "string" && (CATEGORIES as readonly string[]).includes(v);
}

export function isUnit(v: unknown): v is MaterialUnit {
  return typeof v === "string" && (UNITS as readonly string[]).includes(v);
}

/** A job's material list, ordered by work area and when each row was added. */
export async function listMaterials(firmId: string, jobId: string): Promise<Material[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("job_materials")
    .select(
      "id, work_area, material, asbestos_content, category, locations, quantity, unit, source, source_detail, condition, document_id, source_page, extracted_by, confirmed_at",
    )
    .eq("firm_id", firmId)
    .eq("job_id", jobId)
    .order("work_area", { nullsFirst: true })
    .order("created_at");
  if (error) {
    throw new Error(`Could not load the material list: ${error.message}`);
  }
  return data.map((row) => {
    if (row.category !== null && !isCategory(row.category)) {
      throw new Error(`Material ${row.id} has an unknown category`);
    }
    if (row.unit !== null && !isUnit(row.unit)) {
      throw new Error(`Material ${row.id} has an unknown unit`);
    }
    if (!(SOURCES as string[]).includes(row.source)) {
      throw new Error(`Material ${row.id} has an unknown source`);
    }
    if (row.extracted_by !== null && row.extracted_by !== "code" && row.extracted_by !== "ai") {
      throw new Error(`Material ${row.id} has an unknown reader`);
    }
    return {
      id: row.id,
      workArea: row.work_area,
      material: row.material,
      asbestosContent: row.asbestos_content,
      category: row.category,
      locations: row.locations,
      quantity: row.quantity === null ? null : Number(row.quantity),
      unit: row.unit,
      source: row.source as MaterialSource,
      sourceDetail: row.source_detail,
      condition: row.condition,
      documentId: row.document_id,
      sourcePage: row.source_page,
      extractedBy: row.extracted_by,
      confirmed: row.confirmed_at !== null,
    };
  });
}

export async function addMaterial(firmId: string, jobId: string, m: NewMaterial): Promise<void> {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("job_materials").insert({
    firm_id: firmId,
    job_id: jobId,
    work_area: m.workArea,
    material: m.material,
    asbestos_content: m.asbestosContent,
    category: m.category,
    locations: m.locations,
    quantity: m.quantity,
    unit: m.unit,
    source: m.source,
    source_detail: m.sourceDetail,
  });
  if (error) {
    throw new Error(`Could not add the material: ${error.message}`);
  }
}

/**
 * Marks a row as checked by the signed-in reviewer. A row needs a work area
 * before it can be confirmed.
 */
export async function confirmMaterial(
  firmId: string,
  materialId: string,
  reviewerId: string,
): Promise<"confirmed" | "needs-work-area"> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("job_materials")
    .update({ confirmed_by: reviewerId, confirmed_at: new Date().toISOString() })
    .eq("firm_id", firmId)
    .eq("id", materialId)
    .is("confirmed_at", null)
    .not("work_area", "is", null)
    .select("id");
  if (error) {
    throw new Error(`Could not confirm the material: ${error.message}`);
  }
  if (data.length === 1) return "confirmed";
  const { data: row, error: readError } = await supabase
    .from("job_materials")
    .select("work_area, confirmed_at")
    .eq("firm_id", firmId)
    .eq("id", materialId)
    .maybeSingle();
  if (readError) throw new Error(`Could not check the material: ${readError.message}`);
  if (row && row.confirmed_at === null && row.work_area === null) return "needs-work-area";
  throw new Error("That material row was not found or is already confirmed");
}

/** Sets the work area of a row that isn't confirmed yet. */
export async function setMaterialWorkArea(firmId: string, materialId: string, workArea: string): Promise<void> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("job_materials")
    .update({ work_area: workArea })
    .eq("firm_id", firmId)
    .eq("id", materialId)
    .is("confirmed_at", null)
    .select("id");
  if (error) throw new Error(`Could not save the work area: ${error.message}`);
  if (data.length !== 1) throw new Error("That material row was not found or is already confirmed");
}

/**
 * Deletes a row that hasn't been confirmed yet (a mistake on entry). A row
 * that's in a visit's scope can't be deleted: field records point at it.
 */
export async function deleteMaterial(firmId: string, materialId: string): Promise<"deleted" | "in-scope"> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("job_materials")
    .delete()
    .eq("firm_id", firmId)
    .eq("id", materialId)
    .is("confirmed_at", null)
    .select("id");
  if (error?.code === "23503") return "in-scope";
  if (error) {
    throw new Error(`Could not delete the material: ${error.message}`);
  }
  if (data.length !== 1) {
    throw new Error("That material row was not found or is already confirmed");
  }
  return "deleted";
}
