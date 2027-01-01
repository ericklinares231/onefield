import "server-only";
// Reading today's scope: per work area per visit, its items and any scope
// change records (saving goes through field-save.ts). Each table is read on
// its own: these tables link to each other more than once, so a combined
// query would have to name every link (see docs/decisions.md, 2026-11-26).

import { isRemovalMethod, type RemovalMethod } from "@/lib/checklists/removal-methods";
import { isUuid } from "@/lib/checks/uuid";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { type BriefingRecord, sameWorkArea } from "./morning-setup";

export type ScopeItemRecord = {
  id: string;
  scopeId: string;
  materialId: string | null;
  typedMaterial: string | null;
  typedLocation: string | null;
  removalMethod: RemovalMethod;
  removalOther: string | null;
  at: string;
  savedAt: string;
  enteredLater: boolean;
  laterReason: string | null;
};

export type ScopeChangeRecord = {
  id: string;
  scopeItemId: string;
  material: string;
  location: string;
  approvedBy: string;
  basis: "tested" | "assumed";
  basisNote: string | null;
  addedMaterialId: string;
  at: string;
  savedAt: string;
  enteredLater: boolean;
  laterReason: string | null;
};

export type ScopeRecord = {
  id: string;
  briefingId: string;
  visitId: string;
  at: string;
  savedAt: string;
  enteredLater: boolean;
  laterReason: string | null;
  noRemoval: boolean;
  carriedFrom: string | null;
  items: ScopeItemRecord[];
  changes: ScopeChangeRecord[];
};

const SCOPE_COLUMNS = "id, briefing_id, visit_id, at, saved_at, entered_later, later_reason, no_removal, carried_from";
const ITEM_COLUMNS =
  "id, scope_id, material_id, typed_material, typed_location, removal_method, removal_other, at, saved_at, entered_later, later_reason";
const CHANGE_COLUMNS =
  "id, scope_item_id, material, location, approved_by, basis, basis_note, added_material_id, at, saved_at, entered_later, later_reason";

type ScopeRow = {
  id: string;
  briefing_id: string;
  visit_id: string;
  at: string;
  saved_at: string;
  entered_later: boolean;
  later_reason: string | null;
  no_removal: boolean;
  carried_from: string | null;
};

/** Scopes with their items and changes, in time order. */
async function withItems(firmId: string, scopes: ScopeRow[]): Promise<ScopeRecord[]> {
  if (scopes.length === 0) return [];
  const supabase = await createSupabaseServerClient();
  const { data: items, error } = await supabase
    .from("visit_scope_items")
    .select(ITEM_COLUMNS)
    .eq("firm_id", firmId)
    .in("scope_id", scopes.map((s) => s.id))
    .order("at");
  if (error) throw new Error(`Could not load the scope items: ${error.message}`);
  const itemIds = items.map((i) => i.id);
  const { data: changes, error: changeError } =
    itemIds.length === 0
      ? { data: [], error: null }
      : await supabase.from("scope_changes").select(CHANGE_COLUMNS).eq("firm_id", firmId).in("scope_item_id", itemIds).order("at");
  if (changeError) throw new Error(`Could not load the scope changes: ${changeError.message}`);

  const toItem = (i: (typeof items)[number]): ScopeItemRecord => {
    if (!isRemovalMethod(i.removal_method)) throw new Error(`Scope item ${i.id} has an unknown removal method`);
    return {
      id: i.id,
      scopeId: i.scope_id,
      materialId: i.material_id,
      typedMaterial: i.typed_material,
      typedLocation: i.typed_location,
      removalMethod: i.removal_method,
      removalOther: i.removal_other,
      at: i.at,
      savedAt: i.saved_at,
      enteredLater: i.entered_later,
      laterReason: i.later_reason,
    };
  };
  const toChange = (c: (typeof changes)[number]): ScopeChangeRecord => ({
    id: c.id,
    scopeItemId: c.scope_item_id,
    material: c.material,
    location: c.location,
    approvedBy: c.approved_by,
    // The database only accepts these two.
    basis: c.basis as "tested" | "assumed",
    basisNote: c.basis_note,
    addedMaterialId: c.added_material_id,
    at: c.at,
    savedAt: c.saved_at,
    enteredLater: c.entered_later,
    laterReason: c.later_reason,
  });

  return scopes.map((s) => {
    const mine = items.filter((i) => i.scope_id === s.id).map(toItem);
    return {
      id: s.id,
      briefingId: s.briefing_id,
      visitId: s.visit_id,
      at: s.at,
      savedAt: s.saved_at,
      enteredLater: s.entered_later,
      laterReason: s.later_reason,
      noRemoval: s.no_removal,
      carriedFrom: s.carried_from,
      items: mine,
      changes: changes.filter((c) => mine.some((i) => i.id === c.scope_item_id)).map(toChange),
    };
  });
}

/** Today's scope on one visit, one per work area (keyed by briefing). */
export async function listVisitScopes(firmId: string, visitId: string): Promise<ScopeRecord[]> {
  if (!isUuid(visitId)) return [];
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("visit_scopes").select(SCOPE_COLUMNS).eq("firm_id", firmId).eq("visit_id", visitId).order("at");
  if (error) throw new Error(`Could not load today's scope: ${error.message}`);
  return withItems(firmId, data);
}

/**
 * The latest scope for this work area on another visit of the job (any
 * tech): the one a new day's scope starts from. Needs the job's briefings
 * to know each scope's work area.
 */
export async function latestScopeFor(
  firmId: string,
  jobId: string,
  workArea: string,
  visitId: string,
  jobBriefings: BriefingRecord[],
): Promise<ScopeRecord | null> {
  const briefingIds = jobBriefings.filter((b) => sameWorkArea(b.workArea, workArea) && b.visitId !== visitId).map((b) => b.id);
  if (briefingIds.length === 0 || !isUuid(jobId)) return null;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("visit_scopes")
    .select(SCOPE_COLUMNS)
    .eq("firm_id", firmId)
    .eq("job_id", jobId)
    .in("briefing_id", briefingIds)
    .order("at", { ascending: false })
    .limit(1);
  if (error) throw new Error(`Could not load the earlier scope: ${error.message}`);
  const [scope] = await withItems(firmId, data);
  return scope ?? null;
}

/** The latest scope of each work area from the job's other visits (what a new day's scope starts from). */
export async function lastScopesByArea(firmId: string, jobId: string, visitId: string, jobBriefings: BriefingRecord[]): Promise<{ workArea: string; scope: ScopeRecord }[]> {
  if (!isUuid(jobId)) return [];
  const areaOf = new Map(jobBriefings.filter((b) => b.visitId !== visitId).map((b) => [b.id, b.workArea]));
  if (areaOf.size === 0) return [];
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("visit_scopes")
    .select(SCOPE_COLUMNS)
    .eq("firm_id", firmId)
    .eq("job_id", jobId)
    .neq("visit_id", visitId)
    .order("at", { ascending: false });
  if (error) throw new Error(`Could not load the earlier scopes: ${error.message}`);
  // Newest first: the first one seen for a work area is its latest.
  const latest: { workArea: string; row: ScopeRow }[] = [];
  for (const row of data as ScopeRow[]) {
    const workArea = areaOf.get(row.briefing_id);
    if (workArea !== undefined && !latest.some((l) => sameWorkArea(l.workArea, workArea))) latest.push({ workArea, row });
  }
  const scopes = await withItems(firmId, latest.map((l) => l.row));
  return latest.map(({ workArea }, n) => ({ workArea, scope: scopes[n] }));
}

/** Who has approved scope changes on this job before (tap choices for the next one). */
export async function listJobApprovers(firmId: string, jobId: string): Promise<string[]> {
  if (!isUuid(jobId)) return [];
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("scope_changes").select("approved_by").eq("firm_id", firmId).eq("job_id", jobId).order("at");
  if (error) throw new Error(`Could not load earlier approvals: ${error.message}`);
  const seen = new Map<string, string>();
  for (const { approved_by } of data) seen.set(approved_by.trim().toLowerCase(), approved_by.trim());
  return [...seen.values()];
}
