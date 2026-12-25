import "server-only";
// "Fix and check again": after work was stopped (failing or no manometer) or
// not authorized yet, the tech records the cause, the fix and, with
// containment, a new reading. A passing re-check can authorize work; a failing
// one is kept for the reviewer. Called only by saveFieldEntry (field-save.ts).
// The database enforces the same rules (migration 20261129000021).

import { readTypedManometer } from "@/lib/checks/pressure";
import { checkShortText } from "@/lib/checks/short-text";
import { isUuid } from "@/lib/checks/uuid";
import { pressureStop } from "@/lib/checks/work-status";
import type { FieldSaveRequest } from "./field-save-types";
import { entryTime, fail, loadMyOpenVisit, NOT_SAVED_RETRY, type Outcome, type Supabase, retryOutcome } from "./field-save-shared";
import { listVisitMorningSetup } from "./morning-setup";

export async function saveRecheck(
  supabase: Supabase,
  firmId: string,
  userId: string,
  r: Extract<FieldSaveRequest, { type: "save-recheck" }>,
): Promise<Outcome> {
  if (!isUuid(r.recheckId) || !isUuid(r.inspectionId)) return fail("Something went wrong. Reload the page.", "bad id");

  // A retry of a re-check that already reached the server.
  const { data: existing, error: existsError } = await supabase
    .from("work_rechecks")
    .select("cause, fix, manometer_reading, work_authorized")
    .eq("firm_id", firmId)
    .eq("id", r.recheckId)
    .maybeSingle();
  if (existsError) return fail(NOT_SAVED_RETRY, existsError.message);
  if (existing) return retryOutcome(existing, { cause: r.cause, fix: r.fix, manometer_reading: r.typed, work_authorized: r.workAuthorized }, "re-check");

  const visit = await loadMyOpenVisit(supabase, firmId, r.visitId, userId);
  if ("ok" in visit) return visit;
  const setup = (await listVisitMorningSetup(firmId, visit.id)).find((s) => s.inspection?.id === r.inspectionId);
  if (!setup?.inspection) return fail("Save the pre-work inspection for this work area first.", "inspection not found");
  if (setup.work?.authorized) return fail(`Work is already authorized in "${setup.briefing.workArea}".`, "already authorized");

  const time = entryTime(r.tappedAt, r.enteredLater, Date.parse(visit.checked_in_at));
  if ("ok" in time) return time;
  const cause = checkShortText(r.cause, "what caused it", 500);
  if (!cause.ok) return fail(cause.problem, "cause");
  const fix = checkShortText(r.fix, "what was fixed", 500);
  if (!fix.ok) return fail(fix.problem, "fix");
  if (typeof r.workAuthorized !== "boolean") return fail("Something went wrong. Reload the page.", "bad authorization");

  const containment = setup.briefing.answers.containment;
  let reading: number | null = null;
  if (containment !== "none") {
    if (typeof r.typed !== "string") return fail("Enter the new manometer reading.", "no reading");
    const typed = readTypedManometer(r.typed);
    if (!typed.ok) return fail(typed.problem, "bad manometer reading");
    reading = typed.reading;
    if (r.workAuthorized && pressureStop({ reading }, containment)) {
      return fail("Work can't be authorized until the containment pressure passes.", "authorize on failing pressure");
    }
  } else if (r.typed !== null) {
    return fail("Something went wrong. Reload the page.", "reading without containment");
  }

  const { error } = await supabase.from("work_rechecks").insert({
    id: r.recheckId,
    firm_id: firmId,
    job_id: visit.job_id,
    visit_id: visit.id,
    inspection_id: r.inspectionId,
    at: time.at.toISOString(),
    entered_later: r.enteredLater !== null,
    later_reason: time.laterReason,
    cause: cause.value,
    fix: fix.value,
    manometer_reading: reading === null ? null : reading.toFixed(3),
    work_authorized: r.workAuthorized,
  });
  if (!error) return { ok: true };
  if (error.code === "23514" && error.message.includes("already authorized")) {
    return fail(`Work is already authorized in "${setup.briefing.workArea}".`, error.message);
  }
  if (error.code === "23514" && error.message.includes("containment pressure passes")) {
    return fail("Work can't be authorized until the containment pressure passes.", error.message);
  }
  if (error.code === "42501") return fail("You've checked out of this visit, so it can't take new entries.", error.message);
  return fail(NOT_SAVED_RETRY, error.message);
}
