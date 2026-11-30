import "server-only";
// Reading morning setup: supervisor briefings and pre-work inspections
// (saving goes through field-save.ts).

import type { BriefingAnswers, Containment, Decon, Exhaust, Respirator } from "@/lib/checks/briefing";
import type { ManometerAnswer } from "@/lib/checks/pressure";
import type { ItemResult, PreWorkItem, TappedItem } from "@/lib/checklists/pre-work";
import { isUuid } from "@/lib/checks/uuid";
import { type RecheckRecord, type WorkStatus, workStatus } from "@/lib/checks/work-status";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { listMaterials } from "./materials";

export type BriefingRecord = {
  id: string;
  jobId: string;
  visitId: string;
  workArea: string;
  at: string;
  savedAt: string;
  enteredLater: boolean;
  laterReason: string | null;
  answers: BriefingAnswers;
  carriedFrom: string | null;
};

export type InspectionRecord = {
  id: string;
  briefingId: string;
  at: string;
  savedAt: string;
  enteredLater: boolean;
  laterReason: string | null;
  manometer: ManometerAnswer;
  workAuthorized: boolean;
  notAuthorizedReason: string | null;
  /** Null on inspections saved before the crew was asked (2026-11-29). */
  crew: { licensed: boolean; workers: number } | null;
  items: TappedItem[];
  /** "Fix and check again" after work was stopped or not authorized yet, oldest first. */
  rechecks: RecheckRecord[];
};

/** One work area's morning setup on a visit. */
export type MorningSetup = {
  briefing: BriefingRecord;
  /** The briefing it was carried over from, to show what changed (null on day 1). */
  previous: BriefingRecord | null;
  inspection: InspectionRecord | null;
  /** Where work stands (null before the inspection). */
  work: WorkStatus | null;
};

const BRIEFING_COLUMNS =
  "id, job_id, visit_id, work_area, at, saved_at, entered_later, later_reason, supervisor_name, containment, decon, decon_other, negative_air_count, exhaust, exhaust_other, respirator, full_body_suits, personal_samples_requested, carried_from";

type BriefingRow = {
  id: string;
  job_id: string;
  visit_id: string;
  work_area: string;
  at: string;
  saved_at: string;
  entered_later: boolean;
  later_reason: string | null;
  supervisor_name: string;
  containment: string;
  decon: string | null;
  decon_other: string | null;
  negative_air_count: number | null;
  exhaust: string | null;
  exhaust_other: string | null;
  respirator: string;
  full_body_suits: boolean;
  personal_samples_requested: boolean;
  carried_from: string | null;
};

function toBriefing(r: BriefingRow): BriefingRecord {
  return {
    id: r.id,
    jobId: r.job_id,
    visitId: r.visit_id,
    workArea: r.work_area,
    at: r.at,
    savedAt: r.saved_at,
    enteredLater: r.entered_later,
    laterReason: r.later_reason,
    carriedFrom: r.carried_from,
    // The database only accepts the listed codes, so these casts are safe.
    answers: {
      supervisorName: r.supervisor_name,
      containment: r.containment as Containment,
      decon: r.decon as Decon | null,
      deconOther: r.decon_other,
      negativeAirCount: r.negative_air_count,
      exhaust: r.exhaust as Exhaust | null,
      exhaustOther: r.exhaust_other,
      respirator: r.respirator as Respirator,
      fullBodySuits: r.full_body_suits,
      personalSamplesRequested: r.personal_samples_requested,
    },
  };
}

/** Work areas match ignoring case and surrounding spaces, as the database does. */
export const sameWorkArea = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Every briefing on a job that the signed-in person may see, oldest first. */
export async function listJobBriefings(firmId: string, jobId: string): Promise<BriefingRecord[]> {
  if (!isUuid(jobId)) return [];
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("visit_briefings")
    .select(BRIEFING_COLUMNS)
    .eq("firm_id", firmId)
    .eq("job_id", jobId)
    .order("at");
  if (error) throw new Error(`Could not load the job's briefings: ${error.message}`);
  return (data as BriefingRow[]).map(toBriefing);
}

/** The latest earlier briefing for this work area on another visit: the one a new briefing starts from. */
export function latestBriefingFor(briefings: BriefingRecord[], workArea: string, visitId: string): BriefingRecord | null {
  const matches = briefings.filter((b) => sameWorkArea(b.workArea, workArea) && b.visitId !== visitId);
  return matches.length === 0 ? null : matches.reduce((a, b) => (Date.parse(b.at) > Date.parse(a.at) ? b : a));
}

/** Work areas to pick from: the job's material list and earlier briefings. */
export async function workAreaChoices(firmId: string, jobId: string, briefings: BriefingRecord[]): Promise<string[]> {
  const materials = await listMaterials(firmId, jobId);
  const seen = new Map<string, string>();
  for (const area of [...materials.map((m) => m.workArea), ...briefings.map((b) => b.workArea)]) {
    if (area && area.trim() && !seen.has(area.trim().toLowerCase())) seen.set(area.trim().toLowerCase(), area.trim());
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b));
}

/** Morning setup on one visit, one entry per work area, in time order. */
export async function listVisitMorningSetup(firmId: string, visitId: string): Promise<MorningSetup[]> {
  if (!isUuid(visitId)) return [];
  const supabase = await createSupabaseServerClient();
  const { data: rows, error } = await supabase
    .from("visit_briefings")
    .select(BRIEFING_COLUMNS)
    .eq("firm_id", firmId)
    .eq("visit_id", visitId)
    .order("at");
  if (error) throw new Error(`Could not load the briefings: ${error.message}`);
  const briefings = (rows as BriefingRow[]).map(toBriefing);
  if (briefings.length === 0) return [];

  const previousIds = briefings.flatMap((b) => (b.carriedFrom ? [b.carriedFrom] : []));
  const [previous, inspections, rechecks] = await Promise.all([
    previousIds.length === 0
      ? Promise.resolve([] as BriefingRecord[])
      : supabase
          .from("visit_briefings")
          .select(BRIEFING_COLUMNS)
          .eq("firm_id", firmId)
          .in("id", previousIds)
          .then(({ data, error: e }) => {
            if (e) throw new Error(`Could not load the earlier briefings: ${e.message}`);
            return (data as BriefingRow[]).map(toBriefing);
          }),
    supabase
      .from("pre_work_inspections")
      .select(
        "id, briefing_id, at, saved_at, entered_later, later_reason, manometer_reading, no_manometer, work_authorized, not_authorized_reason, crew_licensed, worker_count, pre_work_inspection_items(item, result, note)",
      )
      .eq("firm_id", firmId)
      .eq("visit_id", visitId)
      .then(({ data, error: e }) => {
        if (e) throw new Error(`Could not load the inspections: ${e.message}`);
        return data;
      }),
    supabase
      .from("work_rechecks")
      .select("id, inspection_id, at, saved_at, entered_later, later_reason, cause, fix, manometer_reading, work_authorized")
      .eq("firm_id", firmId)
      .eq("visit_id", visitId)
      .order("at")
      .then(({ data, error: e }) => {
        if (e) throw new Error(`Could not load the re-checks: ${e.message}`);
        return data;
      }),
  ]);

  return briefings.map((briefing) => {
    const i = inspections.find((x) => x.briefing_id === briefing.id);
    const items = (i?.pre_work_inspection_items ?? []) as { item: PreWorkItem; result: ItemResult; note: string | null }[];
    const inspection: InspectionRecord | null = i
        ? {
            id: i.id,
            briefingId: i.briefing_id,
            at: i.at,
            savedAt: i.saved_at,
            enteredLater: i.entered_later,
            laterReason: i.later_reason,
            manometer: i.no_manometer ? { noManometer: true } : { reading: Number(i.manometer_reading) },
            workAuthorized: i.work_authorized,
            notAuthorizedReason: i.not_authorized_reason,
            crew: i.crew_licensed === null || i.worker_count === null ? null : { licensed: i.crew_licensed, workers: i.worker_count },
            items: items.map((t) => ({ item: t.item, result: t.result, note: t.note })),
            rechecks: rechecks
              .filter((r) => r.inspection_id === i.id)
              .map((r) => ({
                id: r.id,
                at: r.at,
                savedAt: r.saved_at,
                enteredLater: r.entered_later,
                laterReason: r.later_reason,
                cause: r.cause,
                fix: r.fix,
                reading: r.manometer_reading === null ? null : Number(r.manometer_reading),
                workAuthorized: r.work_authorized,
              })),
          }
        : null;
    return {
      briefing,
      previous: previous.find((p) => p.id === briefing.carriedFrom) ?? null,
      inspection,
      work: inspection ? workStatus(inspection, inspection.rechecks, briefing.answers.containment) : null,
    };
  });
}
