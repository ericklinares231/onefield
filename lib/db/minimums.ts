import "server-only";
// Reading the firm's sampling minimums (every version), today's work per work
// area and the IH's on-site changes for a job; saving a new version of the
// firm's minimums (admins). Field saves (today's work, on-site changes) go
// through field-save.ts. Row-level security decides who sees what.

import type { ActivityRecord, MinimumChange, Minimums, MinimumsVersion, Rule } from "@/lib/checks/minimums";
import { isUuid } from "@/lib/checks/uuid";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { REMOVED_MEMBER } from "./dashboard";

type Person = { email: string; full_name: string | null } | null;
const nameOf = (p: Person) => (p ? (p.full_name ?? p.email) : REMOVED_MEMBER);

/** Every version of the firm's minimums, oldest first. */
export async function listMinimumVersions(firmId: string): Promise<MinimumsVersion[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("sample_minimums")
    .select(
      "id, prep_background, abatement_area, clearance_under_1500, clearance_under_5000, clearance_5000_up, excursion_per_personal, saved_at, saved_by, profiles(email, full_name)",
    )
    .eq("firm_id", firmId)
    .order("saved_at");
  if (error) throw new Error(`Could not load the sampling minimums: ${error.message}`);
  return data.map((r) => ({
    id: r.id as string,
    prepBackground: r.prep_background as number,
    abatementArea: r.abatement_area as number,
    clearanceUnder1500: r.clearance_under_1500 as number,
    clearanceUnder5000: r.clearance_under_5000 as number,
    clearance5000Up: r.clearance_5000_up as number,
    excursionPerPersonal: r.excursion_per_personal as number,
    savedAt: r.saved_at as string,
    // Null: the starting defaults (no one saved them).
    by: r.saved_by === null ? null : nameOf(r.profiles as unknown as Person),
  }));
}

/** An admin saves a new version (the database checks the role again and stamps the time). */
export async function addMinimumsVersion(firmId: string, userId: string, m: Minimums): Promise<void> {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("sample_minimums").insert({
    firm_id: firmId,
    prep_background: m.prepBackground,
    abatement_area: m.abatementArea,
    clearance_under_1500: m.clearanceUnder1500,
    clearance_under_5000: m.clearanceUnder5000,
    clearance_5000_up: m.clearance5000Up,
    excursion_per_personal: m.excursionPerPersonal,
    saved_by: userId,
  });
  if (error) throw new Error(`Could not save the sampling minimums: ${error.message}`);
}

/** Every "today's work" answer on a job, oldest first. */
export async function listJobActivities(firmId: string, jobId: string): Promise<ActivityRecord[]> {
  if (!isUuid(jobId)) return [];
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("work_area_activities")
    .select("id, visit_id, work_area, prep, abatement, clearance, saved_at")
    .eq("firm_id", firmId)
    .eq("job_id", jobId)
    .order("saved_at");
  if (error) throw new Error(`Could not load today's work: ${error.message}`);
  return data.map((r) => ({
    id: r.id as string,
    visitId: r.visit_id as string,
    workArea: r.work_area as string,
    prep: r.prep as boolean,
    abatement: r.abatement as boolean,
    clearance: r.clearance as boolean,
    savedAt: r.saved_at as string,
  }));
}

/** Every on-site change to a minimum on a job, oldest first. */
export async function listJobMinimumChanges(firmId: string, jobId: string): Promise<MinimumChange[]> {
  if (!isUuid(jobId)) return [];
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("minimum_changes")
    .select("id, visit_id, work_area, rule, minimum, applies_to, reason, saved_at, profiles(email, full_name)")
    .eq("firm_id", firmId)
    .eq("job_id", jobId)
    .order("saved_at");
  if (error) throw new Error(`Could not load the changes to the minimums: ${error.message}`);
  return data.map((r) => ({
    id: r.id as string,
    visitId: r.visit_id as string,
    workArea: r.work_area as string,
    rule: r.rule as Rule,
    minimum: r.minimum as number,
    appliesTo: r.applies_to as "today" | "job",
    reason: r.reason as string,
    savedAt: r.saved_at as string,
    by: nameOf(r.profiles as unknown as Person),
  }));
}
