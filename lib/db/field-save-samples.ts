import "server-only";
// Saving air samples (step 1: samples and pumps). Called only by
// saveFieldEntry (field-save.ts). Every input is checked again here; the
// database's own rules check it a third time. Retries are safe: each sample
// and clearance area carries an id made on the phone.

import { readFlow, readSquareFeet } from "@/lib/checks/samples";
import { checkShortText } from "@/lib/checks/short-text";
import { checkTapTime, TIME_PROBLEM_TEXT } from "@/lib/checks/tap-time";
import { isUuid } from "@/lib/checks/uuid";
import { entryTime, fail, loadMyOpenVisit, loadMyVisit, NOT_SAVED_RETRY, type Outcome, type Supabase, retryOutcome } from "./field-save-shared";
import type { SampleRequest } from "./field-save-types";
import { saveWorkerPick } from "./field-save-workers";

type Req<T extends SampleRequest["type"]> = Extract<SampleRequest, { type: T }>;

export async function startSample(supabase: Supabase, firmId: string, userId: string, r: Req<"start-sample">): Promise<Outcome> {
  if (!isUuid(r.sampleId)) return fail("Something went wrong. Reload the page.", "bad sample id");
  // A retry after a lost reply: already saved.
  const { data: existing, error: existingError } = await supabase.from("air_samples").select("sample_type, method, location, flow_pre_lpm").eq("id", r.sampleId).maybeSingle();
  if (existingError) return fail(NOT_SAVED_RETRY, existingError.message);
  if (existing) return retryOutcome(existing, { sample_type: r.sampleType, method: r.method, location: r.location, flow_pre_lpm: r.flowPre }, "sample");

  const visit = await loadMyOpenVisit(supabase, firmId, r.visitId, userId);
  if ("ok" in visit) return visit;
  if (!Number.isInteger(r.utcOffsetMinutes) || Math.abs(r.utcOffsetMinutes) > 840) {
    return fail("Your phone's clock looks wrong. Check its date and time zone.", "bad utc offset");
  }
  if (r.method !== "PCM" && r.method !== "TEM") return fail("Choose PCM or TEM.", "bad method");
  const workArea = checkShortText(r.workArea, "the work area");
  if (!workArea.ok) return fail(workArea.problem, "work area");
  const location = checkShortText(r.location, "where the sample is");
  if (!location.ok) return fail(location.problem, "location");

  const { data: type, error: typeError } = await supabase
    .from("sample_types")
    .select("code, purpose")
    .eq("firm_id", firmId)
    .eq("code", r.sampleType)
    .eq("active", true)
    .maybeSingle();
  if (typeError) return fail(NOT_SAVED_RETRY, typeError.message);
  if (!type) return fail("That sample type isn't on your firm's list. Reload the page.", "unknown type");
  const blank = type.purpose === "blank";
  const needsWorker = type.purpose === "personal" || type.purpose === "excursion";
  // An older app sends no worker at all: the same as none.
  const pick = r.worker ?? null;
  if (!needsWorker && pick !== null) return fail("Only personal and excursion samples name a worker. Reload the page.", "worker on other sample");

  let flowPre: number | null = null;
  let startedAt: string | null = null;
  let calibratedAt: string | null = null;
  let laterReason: string | null = null;
  if (!blank) {
    const flow = readFlow(r.flowPre ?? "");
    if (!flow.ok) return fail(flow.problem, "flow pre");
    flowPre = flow.lpm;
    const time = entryTime(r.tappedAt, r.enteredLater, Date.parse(visit.checked_in_at));
    if ("ok" in time) return time;
    startedAt = time.at.toISOString();
    laterReason = time.laterReason;
    if (r.calibratedAt !== null) {
      const cal = checkTapTime(r.calibratedAt, Date.now());
      if ("problem" in cal) return fail(TIME_PROBLEM_TEXT[cal.problem], `calibrated ${cal.problem}`);
      calibratedAt = cal.at.toISOString();
    }
  }

  let workerId: string | null = null;
  if (needsWorker) {
    const worker = await saveWorkerPick(supabase, visit, pick);
    if ("ok" in worker) return worker;
    workerId = worker.workerId;
  }

  const { error } = await supabase.from("air_samples").insert({
    id: r.sampleId,
    worker_id: workerId,
    firm_id: firmId,
    job_id: visit.job_id,
    visit_id: visit.id,
    work_area: workArea.value,
    sample_type: type.code,
    purpose: type.purpose, // filled in again by the database from the firm's list
    method: r.method,
    location: location.value,
    utc_offset_minutes: r.utcOffsetMinutes,
    flow_pre_lpm: flowPre,
    calibrated_at: calibratedAt,
    started_at: startedAt,
    start_entered_later: !blank && r.enteredLater !== null,
    start_reason: laterReason,
  });
  if (error) return fail(NOT_SAVED_RETRY, error.message);
  return { ok: true };
}

export async function stopSample(supabase: Supabase, firmId: string, userId: string, r: Req<"stop-sample">): Promise<Outcome> {
  if (!isUuid(r.sampleId)) return fail("Something went wrong. Reload the page.", "bad sample id");
  // Stopping a pump left running is allowed after check-out (with the time entered later).
  const visit = await loadMyVisit(supabase, firmId, r.visitId, userId);
  if (!visit) return fail("This visit wasn't found. Reload the page.", "visit not found");

  const { data: sample, error: loadError } = await supabase
    .from("air_samples")
    .select("id, started_at, stopped_at, purpose")
    .eq("firm_id", firmId)
    .eq("id", r.sampleId)
    .eq("visit_id", visit.id)
    .maybeSingle();
  if (loadError) return fail(NOT_SAVED_RETRY, loadError.message);
  if (!sample) return fail("This sample wasn't found. Reload the page.", "sample not found");
  if (sample.stopped_at) return { ok: true }; // already stopped (a retry)
  if (sample.purpose === "blank" || !sample.started_at) return fail("A field blank has no pump to stop.", "blank");
  if (visit.checked_out_at && !r.enteredLater) {
    return fail("You've checked out, so enter the time the pump stopped and why it's added later.", "stop after check-out");
  }

  const flow = readFlow(r.flowPost);
  if (!flow.ok) return fail(flow.problem, "flow post");
  const time = entryTime(r.tappedAt, r.enteredLater, Date.parse(sample.started_at));
  if ("ok" in time) return time;
  if (time.at.getTime() < Date.parse(sample.started_at)) return fail("The stop time is before the sample started.", "stop before start");

  const { data, error } = await supabase
    .from("air_samples")
    .update({
      stopped_at: time.at.toISOString(),
      flow_post_lpm: flow.lpm,
      stop_entered_later: r.enteredLater !== null,
      stop_reason: time.laterReason,
    })
    .eq("firm_id", firmId)
    .eq("id", sample.id)
    .is("stopped_at", null)
    .select("id");
  if (error) return fail(NOT_SAVED_RETRY, error.message);
  if (data.length !== 1) return fail("Not saved. Reload the page and try again.", "no row updated");
  return { ok: true };
}

export async function setClearanceArea(supabase: Supabase, firmId: string, userId: string, r: Req<"set-clearance-area">): Promise<Outcome> {
  if (!isUuid(r.areaId)) return fail("Something went wrong. Reload the page.", "bad area id");
  const visit = await loadMyOpenVisit(supabase, firmId, r.visitId, userId);
  if ("ok" in visit) return visit;
  const workArea = checkShortText(r.workArea, "the work area");
  if (!workArea.ok) return fail(workArea.problem, "work area");
  const size = readSquareFeet(r.squareFeet);
  if (!size.ok) return fail(size.problem, "square feet");

  const { data: existing, error: existingError } = await supabase
    .from("clearance_areas")
    .select("id, square_feet")
    .eq("visit_id", visit.id)
    .eq("work_area", workArea.value)
    .maybeSingle();
  if (existingError) return fail(NOT_SAVED_RETRY, existingError.message);
  if (existing) {
    if (existing.id === r.areaId) return { ok: true }; // a retry
    return fail(`This work area's size is already recorded (${existing.square_feet.toLocaleString("en-US")} SF).`, "area exists");
  }

  const { error } = await supabase.from("clearance_areas").insert({
    id: r.areaId,
    firm_id: firmId,
    job_id: visit.job_id,
    visit_id: visit.id,
    work_area: workArea.value,
    square_feet: size.squareFeet,
  });
  if (error) return fail(NOT_SAVED_RETRY, error.message);
  return { ok: true };
}
