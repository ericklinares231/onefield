import "server-only";
// Saving visit details (end of day). Called only by saveFieldEntry
// (field-save.ts). The tech can save them after check-out and edit them later:
// each save adds a version and never overwrites the one before it.

import { checkTapTime, TIME_PROBLEM_TEXT } from "@/lib/checks/tap-time";
import { isUuid } from "@/lib/checks/uuid";
import { checkDetails, detailChanges, localDate } from "@/lib/checks/visit-details";
import type { DetailsRequest } from "./field-save-types";
import { fail, loadMyVisit, NOT_SAVED_RETRY, type Outcome, type Supabase } from "./field-save-shared";
import { getVisitDetails } from "./visit-details";

const RELOAD = "These details were changed since you opened this screen. Reload the page and check them again.";

export async function saveVisitDetails(supabase: Supabase, firmId: string, userId: string, r: DetailsRequest): Promise<Outcome> {
  if (!isUuid(r.detailsId) || (r.basedOn !== null && !isUuid(r.basedOn))) return fail("Something went wrong. Reload the page.", "bad id");
  if (!Number.isInteger(r.utcOffsetMinutes) || Math.abs(r.utcOffsetMinutes) > 840) {
    return fail("Your phone's time zone couldn't be read. Reload the page.", "bad offset");
  }

  const visit = await loadMyVisit(supabase, firmId, r.visitId, userId);
  if (!visit) return fail("This visit wasn't found. Reload the page.", "visit not found");
  if (!visit.checked_out_at) return fail("Check out first, then fill in the visit details.", "visit open");

  const versions = await getVisitDetails(firmId, visit.id);
  if (versions.some((v) => v.id === r.detailsId)) return { ok: true }; // a retry
  const latest = versions.at(-1) ?? null;
  if ((latest?.id ?? null) !== r.basedOn) return fail(RELOAD, "based-on mismatch");

  const tap = checkTapTime(r.tappedAt, Date.now());
  if ("problem" in tap) return fail(TIME_PROBLEM_TEXT[tap.problem], tap.problem);

  const checked = checkDetails(r.input);
  if (!checked.ok) return fail(checked.problem, "details");
  const d = checked.details;
  if (latest && detailChanges(latest, d).length === 0) return { ok: true }; // nothing changed

  const { error } = await supabase.from("visit_details").insert({
    id: r.detailsId,
    firm_id: firmId,
    job_id: visit.job_id,
    visit_id: visit.id,
    version: (latest?.version ?? 0) + 1,
    replaces: latest?.id ?? null,
    // The visit's date as the tech saw it, worked out here from the check-in.
    report_date: localDate(visit.checked_in_at, r.utcOffsetMinutes),
    address: d.address,
    on_site_from: d.from,
    on_site_to: d.to,
    lunch_minutes: d.lunch,
    mileage: d.mileage,
    expenses: d.expenses,
    utc_offset_minutes: r.utcOffsetMinutes,
    at: tap.at.toISOString(),
  });
  if (!error) return { ok: true };
  if (error.code === "23505") {
    const now = await getVisitDetails(firmId, visit.id);
    return now.some((v) => v.id === r.detailsId) ? { ok: true } : fail(RELOAD, error.message);
  }
  if (error.code === "42501") return fail("Only the tech who made this visit can fill in its details.", error.message);
  return fail(NOT_SAVED_RETRY, error.message);
}
