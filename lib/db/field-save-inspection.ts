import "server-only";
// Saving a pre-work inspection: the tapped checklist items and the manometer
// (a reading as typed, or "no manometer on site"), all or nothing. Called
// only by saveFieldEntry (field-save.ts).

import { readWorkerCount } from "@/lib/checks/crew";
import { readTypedManometer } from "@/lib/checks/pressure";
import { pressureStop, pressureStopReason } from "@/lib/checks/work-status";
import { isUuid } from "@/lib/checks/uuid";
import { ITEM_LABEL, itemsFor, type TappedItem } from "@/lib/checklists/pre-work";
import type { FieldSaveRequest } from "./field-save-types";
import { entryTime, fail, loadMyOpenVisit, NOT_SAVED_RETRY, type Outcome, type Supabase, retryOutcome } from "./field-save-shared";
import { listVisitMorningSetup } from "./morning-setup";

const MAX_NOTE = 1000;
const MAX_REASON = 500;

type CleanItem = TappedItem & { label_shown: string };

function cleanItems(tapped: TappedItem[], allowed: readonly string[]): CleanItem[] | string {
  if (!Array.isArray(tapped)) return "Something went wrong. Reload the page.";
  const seen = new Set<string>();
  const out: CleanItem[] = [];
  for (const t of tapped) {
    if (!allowed.includes(t.item) || seen.has(t.item)) return "Something went wrong with the checklist. Reload the page.";
    seen.add(t.item);
    if (t.result !== "ok" && t.result !== "problem") return "Something went wrong with the checklist. Reload the page.";
    const note = typeof t.note === "string" && t.note.trim() ? t.note.trim() : null;
    if (note && note.length > MAX_NOTE) return `Keep each checklist note under ${MAX_NOTE} characters.`;
    if (t.result === "problem" && !note) return `Say what the problem is with "${ITEM_LABEL[t.item]}".`;
    out.push({ item: t.item, result: t.result, note, label_shown: ITEM_LABEL[t.item] });
  }
  return out;
}

export async function saveInspection(
  supabase: Supabase,
  firmId: string,
  userId: string,
  r: Extract<FieldSaveRequest, { type: "save-inspection" }>,
): Promise<Outcome> {
  if (!isUuid(r.inspectionId) || !isUuid(r.briefingId)) return fail("Something went wrong. Reload the page.", "bad id");

  // A retry of an inspection that already reached the server.
  const { data: existing, error: existsError } = await supabase
    .from("pre_work_inspections")
    .select("manometer_reading, work_authorized, crew_licensed, worker_count")
    .eq("firm_id", firmId)
    .eq("id", r.inspectionId)
    .maybeSingle();
  if (existsError) throw new Error(`Could not check the inspection: ${existsError.message}`);
  if (existing)
    return retryOutcome(
      existing,
      { manometer_reading: r.manometer && "typed" in r.manometer ? r.manometer.typed : null, work_authorized: r.workAuthorized, crew_licensed: r.crew?.licensed, worker_count: r.crew?.workers },
      "pre-work inspection",
    );

  const visit = await loadMyOpenVisit(supabase, firmId, r.visitId, userId);
  if ("ok" in visit) return visit;
  const setup = (await listVisitMorningSetup(firmId, visit.id)).find((s) => s.briefing.id === r.briefingId);
  if (!setup) return fail("Save the supervisor briefing for this work area first.", "briefing not found");
  if (setup.inspection) {
    return setup.inspection.id === r.inspectionId
      ? { ok: true } // a retry
      : fail(`"${setup.briefing.workArea}" already has a pre-work inspection on this visit.`, "inspection exists");
  }

  const time = entryTime(r.tappedAt, r.enteredLater, Date.parse(visit.checked_in_at));
  if ("ok" in time) return time;

  const containment = setup.briefing.answers.containment;
  let reading: number | null = null;
  if (containment === "none") {
    // No containment: no reading is asked.
    if (!r.manometer || !("none" in r.manometer) || r.manometer.none !== true) {
      return fail("Something went wrong. Reload the page.", "reading without containment");
    }
  } else if ("typed" in r.manometer) {
    const typed = readTypedManometer(r.manometer.typed);
    if (!typed.ok) return fail(typed.problem, "bad manometer reading");
    reading = typed.reading;
  } else if (r.manometer.none !== true) {
    return fail("Enter the manometer reading, or tap \"No manometer on site\".", "no manometer answer");
  }

  if (!r.crew || typeof r.crew !== "object" || typeof r.crew.licensed !== "boolean") {
    return fail("Answer whether the crew is licensed.", "no crew licensed");
  }
  const workers = readWorkerCount(r.crew.workers);
  if (!workers.ok) return fail(workers.problem, "worker count");

  const items = cleanItems(r.items, itemsFor(setup.briefing.answers));
  if (typeof items === "string") return fail(items, "checklist");

  if (typeof r.workAuthorized !== "boolean") return fail("Something went wrong. Reload the page.", "bad authorization");
  // A failing reading or no manometer stops work (with containment).
  const manometer = reading === null ? { noManometer: true as const } : { reading };
  const stop = pressureStop(manometer, containment);
  if (stop && r.workAuthorized) {
    return fail("Work can't be authorized until the containment pressure passes. Save it as work stopped, then use Fix and check again.", "authorize on failing pressure");
  }
  const note = (r.notAuthorizedReason ?? "").trim();
  const notAuthorizedReason = r.workAuthorized
    ? null
    : (stop ? (note ? `${pressureStopReason(manometer)} ${note}` : pressureStopReason(manometer)) : note).slice(0, MAX_REASON);
  if (!r.workAuthorized && !notAuthorizedReason) return fail("Say why work isn't authorized to start yet.", "no reason");

  const { error } = await supabase.rpc("save_pre_work_inspection", {
    p_inspection: {
      id: r.inspectionId,
      firm_id: firmId,
      job_id: visit.job_id,
      visit_id: visit.id,
      briefing_id: r.briefingId,
      at: time.at.toISOString(),
      entered_later: r.enteredLater !== null,
      later_reason: time.laterReason,
      manometer_reading: reading === null ? null : reading.toFixed(3),
      no_manometer: reading === null,
      work_authorized: r.workAuthorized,
      not_authorized_reason: notAuthorizedReason,
      crew_licensed: r.crew.licensed,
      worker_count: workers.workers,
    },
    p_items: items,
  });
  if (!error) return { ok: true };
  if (error.code === "23505") return fail(`"${setup.briefing.workArea}" already has a pre-work inspection on this visit.`, error.message);
  if (error.code === "42501") return fail("You've checked out of this visit, so it can't take new entries.", error.message);
  if (error.code === "23514" && error.message.includes("containment pressure passes")) {
    return fail("Work can't be authorized until the containment pressure passes.", error.message);
  }
  return fail(NOT_SAVED_RETRY, error.message);
}
