import "server-only";
// Saving a supervisor briefing. Called only by saveFieldEntry (field-save.ts).
// Day 1 for a work area: all answers. Later days: the briefing must start
// from the latest earlier one for that work area, with each line confirmed.

import { checkBriefingAnswers, checkConfirmations } from "@/lib/checks/briefing";
import { latestBriefingFor } from "@/lib/checks/setup-records";
import { isUuid } from "@/lib/checks/uuid";
import type { FieldSaveRequest } from "./field-save-types";
import { entryTime, fail, loadMyOpenVisit, NOT_SAVED_RETRY, type Outcome, type Supabase } from "./field-save-shared";
import { listJobBriefings } from "./morning-setup";

const MAX_AREA = 120;
const RELOAD = "Something changed since you opened this screen. Reload the page and check the briefing again.";

async function briefingExists(supabase: Supabase, firmId: string, id: string): Promise<boolean> {
  const { data, error } = await supabase.from("visit_briefings").select("id").eq("firm_id", firmId).eq("id", id).maybeSingle();
  if (error) throw new Error(`Could not check the briefing: ${error.message}`);
  return data !== null;
}

export async function saveBriefing(
  supabase: Supabase,
  firmId: string,
  userId: string,
  r: Extract<FieldSaveRequest, { type: "save-briefing" }>,
): Promise<Outcome> {
  if (!isUuid(r.briefingId) || (r.carriedFrom !== null && !isUuid(r.carriedFrom))) {
    return fail("Something went wrong. Reload the page.", "bad id");
  }
  const workArea = r.workArea.trim();
  if (!workArea) return fail("Choose or type the work area.", "no work area");
  if (workArea.length > MAX_AREA) return fail(`Keep the work area under ${MAX_AREA} characters.`, "work area too long");

  // A retry of a briefing that already reached the server.
  if (await briefingExists(supabase, firmId, r.briefingId)) return { ok: true };

  const visit = await loadMyOpenVisit(supabase, firmId, r.visitId, userId);
  if ("ok" in visit) return visit;
  const time = entryTime(r.tappedAt, r.enteredLater, Date.parse(visit.checked_in_at));
  if ("ok" in time) return time;

  const checked = checkBriefingAnswers(r.answers);
  if (!checked.ok) return fail(checked.problem, "briefing incomplete");
  const answers = checked.answers;

  // The briefing must start from the latest earlier one for this work area.
  const previous = latestBriefingFor(await listJobBriefings(firmId, visit.job_id), workArea, visit.id);
  if ((previous?.id ?? null) !== r.carriedFrom) return fail(RELOAD, "carried-from mismatch");
  if (previous) {
    const confirmed = checkConfirmations(previous.answers, answers, r.confirmations ?? {});
    if (!confirmed.ok) return fail(confirmed.problem, "confirmations");
  }

  const { error } = await supabase.from("visit_briefings").insert({
    id: r.briefingId,
    firm_id: firmId,
    job_id: visit.job_id,
    visit_id: visit.id,
    work_area: workArea,
    at: time.at.toISOString(),
    entered_later: r.enteredLater !== null,
    later_reason: time.laterReason,
    supervisor_name: answers.supervisorName,
    containment: answers.containment,
    decon: answers.decon,
    decon_other: answers.deconOther,
    negative_air_count: answers.negativeAirCount,
    exhaust: answers.exhaust,
    exhaust_other: answers.exhaustOther,
    respirator: answers.respirator,
    full_body_suits: answers.fullBodySuits,
    personal_samples_requested: answers.personalSamplesRequested,
    carried_from: r.carriedFrom,
  });
  if (!error) return { ok: true };
  if (error.code === "23505") {
    if (await briefingExists(supabase, firmId, r.briefingId)) return { ok: true };
    return fail(`There's already a briefing for "${workArea}" on this visit.`, error.message);
  }
  if (error.code === "42501") return fail("You've checked out of this visit, so it can't take new entries.", error.message);
  return fail(NOT_SAVED_RETRY, error.message);
}
