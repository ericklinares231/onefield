import "server-only";
// Saving today's scope and scope change records. Called only by
// saveFieldEntry (field-save.ts). Each item carries an id made on the phone,
// so a retry after a lost reply doesn't save it twice.

import { TECH_SOURCES } from "@/components/labels";
import { isRemovalMethod } from "@/lib/checklists/removal-methods";
import { isCategory } from "@/lib/db/materials";
import { readQuantity } from "@/lib/checks/quantity";
import { jobHasList, needsScopeChange, scopeStatus, type ScopePick } from "@/lib/checks/scope";
import { isUuid } from "@/lib/checks/uuid";
import type { FieldSaveRequest } from "./field-save-types";
import { entryTime, fail, loadMyOpenVisit, NOT_SAVED_RETRY, type Outcome, type Supabase } from "./field-save-shared";
import { listMaterials } from "./materials";
import { listJobBriefings, listVisitMorningSetup } from "./morning-setup";
import { latestScopeFor, listVisitScopes } from "./visit-scope";

const MAX_TEXT = 200;
const MAX_NOTE = 500;
const RELOAD = "Something changed since you opened this screen. Reload the page and check today's scope again.";
const CLOSED = "You've checked out of this visit, so it can't take new entries.";

const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** A short piece of text: required, under the limit. Returns the text or the problem. */
function short(v: unknown, what: string): { ok: true; value: string } | { ok: false; problem: string } {
  const t = text(v);
  if (!t) return { ok: false, problem: `Enter ${what}.` };
  if (t.length > MAX_TEXT) return { ok: false, problem: `Keep ${what} under ${MAX_TEXT} characters.` };
  return { ok: true, value: t };
}

export async function saveScope(
  supabase: Supabase,
  firmId: string,
  userId: string,
  r: Extract<FieldSaveRequest, { type: "save-scope" }>,
): Promise<Outcome> {
  if (!isUuid(r.scopeId) || !isUuid(r.briefingId) || (r.carriedFrom !== null && !isUuid(r.carriedFrom))) {
    return fail("Something went wrong. Reload the page.", "bad id");
  }
  if (!Array.isArray(r.items) || !Array.isArray(r.newMaterials) || typeof r.noRemoval !== "boolean") {
    return fail("Something went wrong. Reload the page.", "bad request");
  }

  const visit = await loadMyOpenVisit(supabase, firmId, r.visitId, userId);
  if ("ok" in visit) return visit;
  const setup = (await listVisitMorningSetup(firmId, visit.id)).find((s) => s.briefing.id === r.briefingId);
  if (!setup) return fail("Save the supervisor briefing for this work area first.", "briefing not found");
  const workArea = setup.briefing.workArea;

  const scopes = await listVisitScopes(firmId, visit.id);
  const existing = scopes.find((s) => s.briefingId === r.briefingId) ?? null;
  if (existing && existing.id !== r.scopeId) return fail(RELOAD, "scope exists with another id");
  if (scopes.some((s) => s.id === r.scopeId && s.briefingId !== r.briefingId)) return fail(RELOAD, "scope id reused");

  const time = entryTime(r.tappedAt, r.enteredLater, Date.parse(visit.checked_in_at));
  if ("ok" in time) return time;

  const materials = await listMaterials(firmId, visit.job_id);

  // A new scope must start from the latest earlier one for this work area (if any).
  if (!existing) {
    const latest = await latestScopeFor(firmId, visit.job_id, workArea, visit.id, await listJobBriefings(firmId, visit.job_id));
    if ((latest?.id ?? null) !== r.carriedFrom) return fail(RELOAD, "carried-from mismatch");
  }

  // Rows entered on site: only for a job that came with only an address.
  const newMaterials = [];
  if (r.newMaterials.length > 0 && jobHasList(materials)) {
    return fail("This job has a material list now. Pick from it, or record a scope change.", "site rows on a listed job");
  }
  for (const m of r.newMaterials) {
    if (!isUuid(m.id) || materials.some((x) => x.id === m.id)) return fail("Something went wrong. Reload the page.", "bad material id");
    const material = short(m.material, "the material");
    if (!material.ok) return fail(material.problem, "site row material");
    const location = short(m.location, "where it is");
    if (!location.ok) return fail(location.problem, "site row location");
    const qty = readQuantity(m.quantity, m.unit);
    if (!qty.ok) return fail(`${material.value}: ${qty.problem}`, "site row quantity");
    if (!(TECH_SOURCES as readonly string[]).includes(m.source)) return fail("Say where this scope came from.", "site row source");
    if (m.category !== null && !isCategory(m.category)) return fail("Something went wrong. Reload the page.", "bad category");
    const asbestos = text(m.asbestosContent);
    if (asbestos.length > MAX_TEXT) return fail(`Keep the asbestos type under ${MAX_TEXT} characters.`, "asbestos too long");
    newMaterials.push({
      id: m.id,
      job_id: visit.job_id,
      firm_id: firmId,
      work_area: workArea,
      material: material.value,
      asbestos_content: asbestos || null,
      category: m.category,
      locations: location.value,
      quantity: qty.quantity,
      unit: qty.unit,
      source_detail: m.source,
    });
  }

  // The items.
  if (r.noRemoval && r.items.length > 0) return fail("You tapped \"No removal today\". Clear it to add materials.", "no removal with items");
  if (!r.noRemoval && r.items.length === 0) {
    return fail(existing ? "Pick something to add to today's scope." : "Pick at least one material, or tap \"No removal today\".", "no items");
  }
  const knownIds = new Set([...materials.map((m) => m.id), ...newMaterials.map((m) => m.id)]);
  const pickedIds = new Set(existing?.items.flatMap((i) => (i.materialId ? [i.materialId] : [])) ?? []);
  const items = [];
  for (const i of r.items) {
    if (!isUuid(i.id) || existing?.items.some((x) => x.id === i.id)) {
      if (existing?.items.some((x) => x.id === i.id)) continue; // already saved by an earlier try
      return fail("Something went wrong. Reload the page.", "bad item id");
    }
    if (!isRemovalMethod(i.removalMethod)) return fail("Pick how each material is being removed.", "bad removal method");
    const removalOther = i.removalMethod === "other" ? short(i.removalOther, "how it's being removed") : null;
    if (removalOther && !removalOther.ok) return fail(removalOther.problem, "removal other");

    let typedMaterial: string | null = null;
    let typedLocation: string | null = null;
    if (i.materialId !== null) {
      if (!isUuid(i.materialId) || !knownIds.has(i.materialId)) return fail(RELOAD, "unknown material");
      if (pickedIds.has(i.materialId)) {
        const name = materials.find((m) => m.id === i.materialId)?.material ?? "That material";
        return fail(`${name} is already in today's scope for ${workArea}.`, "material picked twice");
      }
      pickedIds.add(i.materialId);
    } else {
      const m = short(i.typedMaterial, "what is being removed");
      if (!m.ok) return fail(m.problem, "typed material");
      const l = short(i.typedLocation, "where it is");
      if (!l.ok) return fail(l.problem, "typed location");
      typedMaterial = m.value;
      typedLocation = l.value;
    }
    items.push({
      id: i.id,
      firm_id: firmId,
      job_id: visit.job_id,
      visit_id: visit.id,
      material_id: i.materialId,
      typed_material: typedMaterial,
      typed_location: typedLocation,
      removal_method: i.removalMethod,
      removal_other: removalOther?.ok ? removalOther.value : null,
      at: time.at.toISOString(),
      entered_later: r.enteredLater !== null,
      later_reason: time.laterReason,
    });
  }
  if (existing && items.length === 0) return { ok: true }; // a retry: everything already saved

  const { error } = await supabase.rpc("save_visit_scope", {
    p_scope: {
      id: r.scopeId,
      firm_id: firmId,
      job_id: visit.job_id,
      visit_id: visit.id,
      briefing_id: r.briefingId,
      at: time.at.toISOString(),
      entered_later: r.enteredLater !== null,
      later_reason: time.laterReason,
      no_removal: r.noRemoval,
      carried_from: r.carriedFrom,
    },
    p_materials: newMaterials,
    p_items: items,
  });
  if (!error) return { ok: true };
  if (error.code === "23505") return fail(`Something in this list is already in today's scope for ${workArea}. Reload the page.`, error.message);
  if (error.code === "42501") return fail(CLOSED, error.message);
  return fail(NOT_SAVED_RETRY, error.message);
}

export async function saveScopeChange(
  supabase: Supabase,
  firmId: string,
  userId: string,
  r: Extract<FieldSaveRequest, { type: "save-scope-change" }>,
): Promise<Outcome> {
  if (!isUuid(r.changeId) || !isUuid(r.materialRowId) || !isUuid(r.scopeItemId)) {
    return fail("Something went wrong. Reload the page.", "bad id");
  }

  const visit = await loadMyOpenVisit(supabase, firmId, r.visitId, userId);
  if ("ok" in visit) return visit;
  const scopes = await listVisitScopes(firmId, visit.id);
  const scope = scopes.find((s) => s.items.some((i) => i.id === r.scopeItemId));
  const item = scope?.items.find((i) => i.id === r.scopeItemId);
  if (!scope || !item) return fail(RELOAD, "scope item not found");
  const already = scope.changes.find((c) => c.scopeItemId === item.id);
  if (already) return already.id === r.changeId ? { ok: true } : fail("This material already has a scope change record.", "change exists");

  const setup = (await listVisitMorningSetup(firmId, visit.id)).find((s) => s.briefing.id === scope.briefingId);
  if (!setup) return fail(RELOAD, "briefing not found");
  const workArea = setup.briefing.workArea;
  const materials = await listMaterials(firmId, visit.job_id);
  const pick: ScopePick =
    item.materialId !== null
      ? { materialId: item.materialId, typedMaterial: null, typedLocation: null }
      : { materialId: null, typedMaterial: item.typedMaterial ?? "", typedLocation: item.typedLocation ?? "" };
  if (!needsScopeChange(scopeStatus(pick, materials, workArea))) {
    return fail(`This material is on the ${workArea} list, so it doesn't need a scope change.`, "change not needed");
  }

  const time = entryTime(r.tappedAt, r.enteredLater, Date.parse(visit.checked_in_at));
  if ("ok" in time) return time;

  const material = short(r.material, "what is being removed");
  if (!material.ok) return fail(material.problem, "material");
  const location = short(r.location, "where it is");
  if (!location.ok) return fail(location.problem, "location");
  const approvedBy = short(r.approvedBy, "who approved it");
  if (!approvedBy.ok) return fail(approvedBy.problem, "approved by");
  if (r.basis !== "tested" && r.basis !== "assumed") return fail("Tap Tested or Assumed.", "basis");
  const basisNote = text(r.basisNote);
  if (basisNote.length > MAX_NOTE) return fail(`Keep the note under ${MAX_NOTE} characters.`, "basis note");
  const qty = readQuantity(r.quantity, r.unit);
  if (!qty.ok) return fail(qty.problem, "quantity");

  const { error } = await supabase.rpc("save_scope_change", {
    p_change: {
      id: r.changeId,
      firm_id: firmId,
      job_id: visit.job_id,
      visit_id: visit.id,
      scope_item_id: item.id,
      material: material.value,
      location: location.value,
      approved_by: approvedBy.value,
      basis: r.basis,
      basis_note: basisNote || null,
      at: time.at.toISOString(),
      entered_later: r.enteredLater !== null,
      later_reason: time.laterReason,
    },
    p_material: {
      id: r.materialRowId,
      job_id: visit.job_id,
      firm_id: firmId,
      work_area: workArea,
      material: material.value,
      locations: location.value,
      quantity: qty.quantity,
      unit: qty.unit,
      source_detail: `Scope change, approved by ${approvedBy.value}`,
    },
  });
  if (!error) return { ok: true };
  if (error.code === "23505") return fail("This material already has a scope change record. Reload the page.", error.message);
  if (error.code === "42501") return fail(CLOSED, error.message);
  return fail(NOT_SAVED_RETRY, error.message);
}
