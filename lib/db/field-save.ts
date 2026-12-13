import "server-only";
// THE one function every field save goes through (see CLAUDE.md, Data and
// sync). It checks the times, saves, and logs the attempt (success or
// failure) in the save log, along with any earlier attempts that never reached
// the server. Saves are safe to retry: each item carries an id made on the
// phone, so a retry after a lost reply doesn't save it twice.
//
// The handlers live next door: field-save-visit (check in, log, check out),
// field-save-briefing, field-save-inspection, field-save-recheck and
// field-save-scope (morning setup),
// field-save-details (end of day), field-save-samples (air samples),
// field-save-counts (fiber counts), field-save-minimums (today's work, minimums),
// field-save-photos (photos).

import { isUuid } from "@/lib/checks/uuid";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { saveBriefing } from "./field-save-briefing";
import { countSample } from "./field-save-counts";
import { changeMinimum, setActivities } from "./field-save-minimums";
import { saveInspection } from "./field-save-inspection";
import { removePhoto, savePhoto } from "./field-save-photos";
import { saveRecheck } from "./field-save-recheck";
import { saveVisitDetails } from "./field-save-details";
import { setClearanceArea, startSample, stopSample } from "./field-save-samples";
import { saveScope, saveScopeChange } from "./field-save-scope";
import { fail, NOT_SAVED_RETRY, type Outcome, type Supabase } from "./field-save-shared";
import type { FieldSaveContext, FieldSaveRequest, FieldSaveResult } from "./field-save-types";
import { addNote, checkIn, checkOut } from "./field-save-visit";

const MAX_EARLIER_FAILURES = 20;

async function logAttempts(supabase: Supabase, firmId: string, rows: Record<string, unknown>[]): Promise<void> {
  if (rows.length === 0) return;
  const { error } = await supabase.from("save_attempts").insert(rows);
  // The save itself already happened (or failed with its own message); a
  // missing log row is reported in the server log, not to the tech.
  if (error) console.error(`Could not write the save log: ${error.message}`);
}

function handle(supabase: Supabase, firmId: string, userId: string, request: FieldSaveRequest): Promise<Outcome> {
  switch (request.type) {
    case "check-in":
      return checkIn(supabase, firmId, userId, request);
    case "add-note":
      return addNote(supabase, firmId, userId, request);
    case "check-out":
      return checkOut(supabase, firmId, userId, request);
    case "save-briefing":
      return saveBriefing(supabase, firmId, userId, request);
    case "save-inspection":
      return saveInspection(supabase, firmId, userId, request);
    case "save-recheck":
      return saveRecheck(supabase, firmId, userId, request);
    case "save-scope":
      return saveScope(supabase, firmId, userId, request);
    case "save-scope-change":
      return saveScopeChange(supabase, firmId, userId, request);
    case "save-visit-details":
      return saveVisitDetails(supabase, firmId, userId, request);
    case "start-sample":
      return startSample(supabase, firmId, userId, request);
    case "stop-sample":
      return stopSample(supabase, firmId, userId, request);
    case "set-clearance-area":
      return setClearanceArea(supabase, firmId, userId, request);
    case "count-sample":
      return countSample(supabase, firmId, request);
    case "set-activities":
      return setActivities(supabase, firmId, userId, request);
    case "change-minimum":
      return changeMinimum(supabase, firmId, userId, request);
    case "save-photo":
      return savePhoto(supabase, firmId, userId, request);
    case "remove-photo":
      return removePhoto(supabase, firmId, userId, request);
  }
}

const jobIdOf = (r: FieldSaveRequest) => (r.type === "check-in" ? r.jobId : null);

export async function saveFieldEntry(
  firmId: string,
  request: FieldSaveRequest,
  context: FieldSaveContext,
): Promise<FieldSaveResult> {
  const supabase = await createSupabaseServerClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims.sub;
  if (typeof userId !== "string") return { ok: false, message: "You've been signed out. Sign in again." };

  const earlier = context.earlierFailures.slice(0, MAX_EARLIER_FAILURES).map((f) => ({
    firm_id: firmId,
    user_id: userId,
    job_id: f.jobId && isUuid(f.jobId) ? f.jobId : null,
    visit_id: f.visitId && isUuid(f.visitId) ? f.visitId : null,
    action: String(f.action).slice(0, 40),
    ok: false,
    error: String(f.error).slice(0, 500),
    device_online: typeof f.deviceOnline === "boolean" ? f.deviceOnline : null,
    tried_at: Number.isFinite(Date.parse(f.triedAt)) ? f.triedAt : new Date().toISOString(),
  }));

  let outcome: Outcome;
  try {
    outcome = await handle(supabase, firmId, userId, request);
  } catch (e) {
    outcome = fail(NOT_SAVED_RETRY, String(e));
  }

  await logAttempts(supabase, firmId, [
    ...earlier,
    {
      firm_id: firmId,
      user_id: userId,
      job_id: jobIdOf(request),
      visit_id: isUuid(request.visitId) ? request.visitId : null,
      action: request.type,
      ok: outcome.ok,
      error: outcome.ok ? null : outcome.detail.slice(0, 500),
      device_online: context.deviceOnline,
      tried_at: new Date().toISOString(),
    },
  ]);

  return outcome.ok ? { ok: true } : { ok: false, message: outcome.message };
}
