import "server-only";
// THE one function every field save goes through (see CLAUDE.md, Data and
// sync). It checks the times, saves, and logs the attempt (success or
// failure) in the save log, along with any earlier attempts that never reached
// the server. Saves are safe to retry: each item carries an id made on the
// phone, so a retry after a lost reply doesn't save it twice.

import { checkLaterTime, checkTapTime, TIME_PROBLEM_TEXT } from "@/lib/checks/tap-time";
import { isUuid } from "@/lib/checks/uuid";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { FieldSaveContext, FieldSaveRequest, FieldSaveResult } from "./field-save-types";

type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;
type Outcome = { ok: true } | { ok: false; message: string; detail: string };

const MAX_EARLIER_FAILURES = 20;
const MAX_NOTE = 4000;
const MAX_REASON = 500;

const fail = (message: string, detail = message): Outcome => ({ ok: false, message, detail });

async function loadMyVisit(supabase: Supabase, firmId: string, visitId: string, userId: string) {
  if (!isUuid(visitId)) return null;
  const { data, error } = await supabase
    .from("visits")
    .select("id, job_id, checked_in_at, checked_out_at")
    .eq("firm_id", firmId)
    .eq("id", visitId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(`Could not load the visit: ${error.message}`);
  return data;
}

async function checkIn(supabase: Supabase, firmId: string, userId: string, r: Extract<FieldSaveRequest, { type: "check-in" }>): Promise<Outcome> {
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
  return fail("Not saved. Tap to retry.", error.message);
}

async function addNote(supabase: Supabase, firmId: string, userId: string, r: Extract<FieldSaveRequest, { type: "add-note" }>): Promise<Outcome> {
  if (!isUuid(r.lineId)) return fail("Something went wrong. Reload the page.", "bad id");
  const body = r.body.trim();
  if (!body) return fail("Type something to add to the log.", "empty note");
  if (body.length > MAX_NOTE) return fail(`Keep each log entry under ${MAX_NOTE} characters.`, "note too long");
  const visit = await loadMyVisit(supabase, firmId, r.visitId, userId);
  if (!visit) return fail("This visit wasn't found. Reload the page.", "visit not found");
  if (visit.checked_out_at) return fail("You've checked out of this visit, so it can't take new entries.", "visit closed");

  let at: Date;
  let laterReason: string | null = null;
  if (r.enteredLater) {
    laterReason = r.enteredLater.reason.trim().slice(0, MAX_REASON);
    if (!laterReason) return fail("Say why this is being added later.", "no reason");
    const t = checkLaterTime(r.enteredLater.at, Date.now(), Date.parse(visit.checked_in_at));
    if ("problem" in t) return fail(TIME_PROBLEM_TEXT[t.problem], t.problem);
    at = t.at;
  } else {
    const t = checkTapTime(r.tappedAt, Date.now());
    if ("problem" in t) return fail(TIME_PROBLEM_TEXT[t.problem], t.problem);
    at = t.at;
  }

  const { error } = await supabase.from("visit_log").insert({
    id: r.lineId,
    firm_id: firmId,
    job_id: visit.job_id,
    visit_id: visit.id,
    kind: "note",
    at: at.toISOString(),
    body,
    entered_later: r.enteredLater !== null,
    later_reason: laterReason,
  });
  if (!error) return { ok: true };
  if (error.code === "23505") return { ok: true }; // already saved by an earlier try
  return fail("Not saved. Tap to retry.", error.message);
}

async function checkOut(supabase: Supabase, firmId: string, userId: string, r: Extract<FieldSaveRequest, { type: "check-out" }>): Promise<Outcome> {
  const visit = await loadMyVisit(supabase, firmId, r.visitId, userId);
  if (!visit) return fail("This visit wasn't found. Reload the page.", "visit not found");
  if (visit.checked_out_at) return { ok: true }; // already checked out (a retry)

  const checkedInMs = Date.parse(visit.checked_in_at);
  let at: Date;
  let reason: string | null = null;
  if (r.enteredLater) {
    reason = r.enteredLater.reason.trim().slice(0, MAX_REASON);
    if (!reason) return fail("Say why the check-out time is being entered later.", "no reason");
    const t = checkLaterTime(r.enteredLater.at, Date.now(), checkedInMs);
    if ("problem" in t) return fail(TIME_PROBLEM_TEXT[t.problem], t.problem);
    at = t.at;
  } else {
    const t = checkTapTime(r.tappedAt, Date.now());
    if ("problem" in t) return fail(TIME_PROBLEM_TEXT[t.problem], t.problem);
    if (t.at.getTime() < checkedInMs) return fail(TIME_PROBLEM_TEXT["before-check-in"], "before-check-in");
    at = t.at;
  }

  const { data, error } = await supabase
    .from("visits")
    .update({
      checked_out_at: at.toISOString(),
      checked_out_saved_at: new Date().toISOString(), // replaced by the server's own time
      checkout_entered_later: r.enteredLater !== null,
      checkout_reason: reason,
    })
    .eq("firm_id", firmId)
    .eq("id", visit.id)
    .is("checked_out_at", null)
    .select("id");
  if (error) return fail("Not saved. Tap to retry.", error.message);
  if (data.length !== 1) return fail("Not saved. Reload the page and try again.", "no row updated");
  return { ok: true };
}

async function logAttempts(supabase: Supabase, firmId: string, rows: Record<string, unknown>[]): Promise<void> {
  if (rows.length === 0) return;
  const { error } = await supabase.from("save_attempts").insert(rows);
  // The save itself already happened (or failed with its own message); a
  // missing log row is reported in the server log, not to the tech.
  if (error) console.error(`Could not write the save log: ${error.message}`);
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
    if (request.type === "check-in") outcome = await checkIn(supabase, firmId, userId, request);
    else if (request.type === "add-note") outcome = await addNote(supabase, firmId, userId, request);
    else outcome = await checkOut(supabase, firmId, userId, request);
  } catch (e) {
    outcome = fail("Not saved. Tap to retry.", String(e));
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
