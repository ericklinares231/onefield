import "server-only";
import type { MaterialCategory } from "@/lib/checks/job-setup";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type MaterialUnit = "SF" | "LF" | "each";
export type MaterialSource = "inspection_report" | "tech_entered";

export type Material = {
  id: string;
  workArea: string;
  material: string;
  asbestosContent: string | null;
  category: MaterialCategory | null;
  locations: string | null;
  quantity: number | null;
  unit: MaterialUnit | null;
  source: MaterialSource;
  sourceDetail: string | null;
  confirmed: boolean;
};

export type NewMaterial = Omit<Material, "id" | "confirmed">;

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
      "id, work_area, material, asbestos_content, category, locations, quantity, unit, source, source_detail, confirmed_at",
    )
    .eq("firm_id", firmId)
    .eq("job_id", jobId)
    .order("work_area")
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
    if (row.source !== "inspection_report" && row.source !== "tech_entered") {
      throw new Error(`Material ${row.id} has an unknown source`);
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
      source: row.source,
      sourceDetail: row.source_detail,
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

/** Marks a row as checked by the signed-in reviewer. */
export async function confirmMaterial(
  firmId: string,
  materialId: string,
  reviewerId: string,
): Promise<void> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("job_materials")
    .update({ confirmed_by: reviewerId, confirmed_at: new Date().toISOString() })
    .eq("firm_id", firmId)
    .eq("id", materialId)
    .is("confirmed_at", null)
    .select("id");
  if (error) {
    throw new Error(`Could not confirm the material: ${error.message}`);
  }
  if (data.length !== 1) {
    throw new Error("That material row was not found or is already confirmed");
  }
}

/** Deletes a row that hasn't been confirmed yet (a mistake on entry). */
export async function deleteMaterial(firmId: string, materialId: string): Promise<void> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("job_materials")
    .delete()
    .eq("firm_id", firmId)
    .eq("id", materialId)
    .is("confirmed_at", null)
    .select("id");
  if (error) {
    throw new Error(`Could not delete the material: ${error.message}`);
  }
  if (data.length !== 1) {
    throw new Error("That material row was not found or is already confirmed");
  }
}
