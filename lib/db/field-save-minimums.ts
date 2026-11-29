import "server-only";
// Saving today's work in a work area and the IH's on-site changes to a
// minimum (air samples step 3). Called only by saveFieldEntry (field-save.ts),
// on the tech's own open visit. Add-only: a change is a new row, the newest
// wins. Retries are safe: each row carries an id made on the phone.

import { readMinimum, RULES } from "@/lib/checks/minimums";
import { checkShortText } from "@/lib/checks/short-text";
import { isUuid } from "@/lib/checks/uuid";
import { fail, loadMyOpenVisit, NOT_SAVED_RETRY, type Outcome, type Supabase } from "./field-save-shared";
import type { MinimumsRequest } from "./field-save-types";

type Req<T extends MinimumsRequest["type"]> = Extract<MinimumsRequest, { type: T }>;

async function alreadySaved(supabase: Supabase, table: string, id: string): Promise<Outcome | null> {
  const { data, error } = await supabase.from(table).select("id").eq("id", id).maybeSingle();
  if (error) return fail(NOT_SAVED_RETRY, error.message);
  return data ? { ok: true } : null;
}

export async function setActivities(supabase: Supabase, firmId: string, userId: string, r: Req<"set-activities">): Promise<Outcome> {
  if (!isUuid(r.activityId)) return fail("Something went wrong. Reload the page.", "bad activity id");
  const done = await alreadySaved(supabase, "work_area_activities", r.activityId);
  if (done) return done;
  const visit = await loadMyOpenVisit(supabase, firmId, r.visitId, userId);
  if ("ok" in visit) return visit;
  const workArea = checkShortText(r.workArea, "the work area");
  if (!workArea.ok) return fail(workArea.problem, "work area");
  if (typeof r.prep !== "boolean" || typeof r.abatement !== "boolean" || typeof r.clearance !== "boolean") {
    return fail("Something went wrong. Reload the page.", "bad activities");
  }
  if (!r.prep && !r.abatement && !r.clearance) return fail("Tap at least one: prep work, abatement or final clearance.", "no activity");

  const { error } = await supabase.from("work_area_activities").insert({
    id: r.activityId,
    firm_id: firmId,
    job_id: visit.job_id,
    visit_id: visit.id,
    work_area: workArea.value,
    prep: r.prep,
    abatement: r.abatement,
    clearance: r.clearance,
  });
  if (error) return fail(NOT_SAVED_RETRY, error.message);
  return { ok: true };
}

export async function changeMinimum(supabase: Supabase, firmId: string, userId: string, r: Req<"change-minimum">): Promise<Outcome> {
  if (!isUuid(r.changeId)) return fail("Something went wrong. Reload the page.", "bad change id");
  const done = await alreadySaved(supabase, "minimum_changes", r.changeId);
  if (done) return done;
  const visit = await loadMyOpenVisit(supabase, firmId, r.visitId, userId);
  if ("ok" in visit) return visit;
  const workArea = checkShortText(r.workArea, "the work area");
  if (!workArea.ok) return fail(workArea.problem, "work area");
  if (!RULES.includes(r.rule)) return fail("Something went wrong. Reload the page.", "bad rule");
  if (r.appliesTo !== "today" && r.appliesTo !== "job") return fail("Choose today only or the rest of this job.", "bad applies to");
  const minimum = readMinimum(r.minimum);
  if (!minimum.ok) return fail(minimum.problem, "minimum");
  if (r.rule === "clearance" && minimum.minimum < 1) return fail("A final clearance needs at least 1 sample.", "clearance 0");
  const reason = checkShortText(r.reason, "why the minimum changes", 500);
  if (!reason.ok) return fail(reason.problem, "reason");

  const { error } = await supabase.from("minimum_changes").insert({
    id: r.changeId,
    firm_id: firmId,
    job_id: visit.job_id,
    visit_id: visit.id,
    work_area: workArea.value,
    rule: r.rule,
    minimum: minimum.minimum,
    applies_to: r.appliesTo,
    reason: reason.value,
  });
  if (error) return fail(NOT_SAVED_RETRY, error.message);
  return { ok: true };
}
