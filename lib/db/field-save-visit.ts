import "server-only";
// Saving check-in, log entries and check-out. Called only by saveFieldEntry
// (field-save.ts). Each item carries an id made on the phone, so a retry
// after a lost reply doesn't save it twice.

import { checkTapTime, TIME_PROBLEM_TEXT } from "@/lib/checks/tap-time";
import { isUuid } from "@/lib/checks/uuid";
import type { FieldSaveRequest } from "./field-save-types";
import { entryTime, fail, loadMyOpenVisit, loadMyVisit, NOT_SAVED_RETRY, type Outcome, type Supabase, retryOutcome } from "./field-save-shared";
import { clearIncoming, clearUnusedPhotoFiles } from "./photo-secret";

const MAX_NOTE = 4000;

export async function checkIn(supabase: Supabase, firmId: string, userId: string, r: Extract<FieldSaveRequest, { type: "check-in" }>): Promise<Outcome> {
  if (!isUuid(r.visitId) || !isUuid(r.jobId)) return fail("Something went wrong. Reload the page.", "bad id");
  const time = checkTapTime(r.tappedAt, Date.now());
  if ("problem" in time) return fail(TIME_PROBLEM_TEXT[time.problem], time.problem);
  const { error } = await supabase.from("visits").insert({
    id: r.visitId,
    firm_id: firmId,
    job_id: r.jobId,
    user_id: userId,
    checked_in_at: time.at.toISOString(),
  });
  if (!error) return { ok: true };
  if (error.code === "23505") {
    // Either this exact check-in was already saved (a retry), or the person
    // is still checked in somewhere else.
    if (await loadMyVisit(supabase, firmId, r.visitId, userId)) return { ok: true };
    return fail("You're still checked in at another job. Check out there first.", error.message);
  }
  if (error.code === "42501") return fail("You're not assigned to this job, or it's marked complete.", error.message);
  return fail(NOT_SAVED_RETRY, error.message);
}

export async function addNote(supabase: Supabase, firmId: string, userId: string, r: Extract<FieldSaveRequest, { type: "add-note" }>): Promise<Outcome> {
  if (!isUuid(r.lineId)) return fail("Something went wrong. Reload the page.", "bad id");
  const body = r.body.trim();
  if (!body) return fail("Type something to add to the log.", "empty note");
  if (body.length > MAX_NOTE) return fail(`Keep each log entry under ${MAX_NOTE} characters.`, "note too long");
  if (typeof r.spoken !== "boolean") return fail("OneField was updated. Reload the page: your note is kept.", "spoken mark missing (page from before the update)");
  const visit = await loadMyOpenVisit(supabase, firmId, r.visitId, userId);
  if ("ok" in visit) return visit;

  const time = entryTime(r.tappedAt, r.enteredLater, Date.parse(visit.checked_in_at));
  if ("ok" in time) return time;

  const { error } = await supabase.from("visit_log").insert({
    id: r.lineId,
    firm_id: firmId,
    job_id: visit.job_id,
    visit_id: visit.id,
    kind: "note",
    at: time.at.toISOString(),
    body,
    entered_later: r.enteredLater !== null,
    later_reason: time.laterReason,
    spoken: r.spoken,
  });
  if (!error) return { ok: true };
  if (error.code === "23505") {
    // Already saved by an earlier try: only if it's the same note.
    const { data: saved, error: readError } = await supabase.from("visit_log").select("body, entered_later, later_reason, spoken").eq("firm_id", firmId).eq("id", r.lineId).maybeSingle();
    if (readError || !saved) return fail(NOT_SAVED_RETRY, readError?.message ?? error.message);
    return retryOutcome(saved, { body, entered_later: r.enteredLater !== null, later_reason: time.laterReason, spoken: r.spoken }, "note");
  }
  return fail(NOT_SAVED_RETRY, error.message);
}

export async function checkOut(supabase: Supabase, firmId: string, userId: string, r: Extract<FieldSaveRequest, { type: "check-out" }>): Promise<Outcome> {
  const visit = await loadMyVisit(supabase, firmId, r.visitId, userId);
  if (!visit) return fail("This visit wasn't found. Reload the page.", "visit not found");
  if (visit.checked_out_at) return { ok: true }; // already checked out (a retry)

  const checkedInMs = Date.parse(visit.checked_in_at);
  const time = entryTime(r.tappedAt, r.enteredLater, checkedInMs);
  if ("ok" in time) return time;
  if (!r.enteredLater && time.at.getTime() < checkedInMs) return fail(TIME_PROBLEM_TEXT["before-check-in"], "before-check-in");

  const { data, error } = await supabase
    .from("visits")
    .update({
      checked_out_at: time.at.toISOString(),
      checked_out_saved_at: new Date().toISOString(), // replaced by the server's own time
      checkout_entered_later: r.enteredLater !== null,
      checkout_reason: time.laterReason,
    })
    .eq("firm_id", firmId)
    .eq("id", visit.id)
    .is("checked_out_at", null)
    .select("id");
  if (error) return fail(NOT_SAVED_RETRY, error.message);
  if (data.length !== 1) return fail("Not saved. Reload the page and try again.", "no row updated");
  // Photos picked on this visit but never saved (the holding folder), and photo files no
  // saved photo uses (removed, or left by a failed save). The check-out is already saved:
  // a failure here is only logged, and one doesn't stop the other.
  for (const [what, clear] of [["unsaved photos", clearIncoming], ["unused photo files", clearUnusedPhotoFiles]] as const) {
    try {
      await clear(firmId, visit.id);
    } catch (e) {
      console.error(`Could not clear ${what} at check-out: ${String(e)}`);
    }
  }
  return { ok: true };
}
