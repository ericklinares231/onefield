import "server-only";
// Reading air samples, the firm's sample types and clearance areas (saving
// goes through field-save.ts). Row-level security decides who sees what: the
// office sees the firm's, a tech their own.

import type { Method, Purpose } from "@/lib/checks/samples";
import { isUuid } from "@/lib/checks/uuid";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { REMOVED_MEMBER } from "./dashboard";

export type SampleType = { code: string; label: string; purpose: Purpose };

/** The firm's active sample types, in the firm's order (with includeInactive, retired ones too, e.g. to label an old sheet). */
export async function listSampleTypes(firmId: string, o: { includeInactive?: boolean } = {}): Promise<SampleType[]> {
  const supabase = await createSupabaseServerClient();
  let query = supabase.from("sample_types").select("code, label, purpose").eq("firm_id", firmId);
  if (!o.includeInactive) query = query.eq("active", true);
  const { data, error } = await query.order("sort_order");
  if (error) throw new Error(`Could not load the sample types: ${error.message}`);
  return data as SampleType[];
}

export type AirSample = {
  id: string;
  code: string;
  workArea: string;
  sampleType: string;
  purpose: Purpose;
  method: Method;
  location: string;
  utcOffsetMinutes: number;
  flowPreLpm: number | null;
  calibratedAt: string | null;
  startedAt: string | null;
  startEnteredLater: boolean;
  startReason: string | null;
  stoppedAt: string | null;
  flowPostLpm: number | null;
  stopEnteredLater: boolean;
  stopReason: string | null;
  /** Personal and excursion samples: the worker on the job (never their identity). */
  workerId: string | null;
};

const COLUMNS =
  "id, sample_code, work_area, sample_type, purpose, method, location, utc_offset_minutes, flow_pre_lpm, calibrated_at, started_at, start_entered_later, start_reason, stopped_at, flow_post_lpm, stop_entered_later, stop_reason, worker_id";

type Row = {
  id: string;
  sample_code: string;
  work_area: string;
  sample_type: string;
  purpose: Purpose;
  method: Method;
  location: string;
  utc_offset_minutes: number;
  flow_pre_lpm: string | number | null;
  calibrated_at: string | null;
  started_at: string | null;
  start_entered_later: boolean;
  start_reason: string | null;
  stopped_at: string | null;
  flow_post_lpm: string | number | null;
  stop_entered_later: boolean;
  stop_reason: string | null;
  worker_id: string | null;
};

const num = (v: string | number | null) => (v === null ? null : Number(v));

/** A visit's samples, in ID order. */
export async function listVisitSamples(firmId: string, visitId: string): Promise<AirSample[]> {
  if (!isUuid(visitId)) return [];
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("air_samples").select(COLUMNS).eq("firm_id", firmId).eq("visit_id", visitId).order("sample_code");
  if (error) throw new Error(`Could not load the samples: ${error.message}`);
  return (data as Row[]).map((r) => ({
    id: r.id,
    code: r.sample_code,
    workArea: r.work_area,
    sampleType: r.sample_type,
    purpose: r.purpose,
    method: r.method,
    location: r.location,
    utcOffsetMinutes: r.utc_offset_minutes,
    flowPreLpm: num(r.flow_pre_lpm),
    calibratedAt: r.calibrated_at,
    startedAt: r.started_at,
    startEnteredLater: r.start_entered_later,
    startReason: r.start_reason,
    stoppedAt: r.stopped_at,
    flowPostLpm: num(r.flow_post_lpm),
    stopEnteredLater: r.stop_entered_later,
    stopReason: r.stop_reason,
    workerId: r.worker_id,
  }));
}

/** A visit's recorded containment sizes, by work area. */
export async function listClearanceAreas(firmId: string, visitId: string): Promise<Map<string, number>> {
  if (!isUuid(visitId)) return new Map();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("clearance_areas").select("work_area, square_feet").eq("firm_id", firmId).eq("visit_id", visitId);
  if (error) throw new Error(`Could not load the clearance areas: ${error.message}`);
  return new Map(data.map((r) => [r.work_area as string, r.square_feet as number]));
}

export type SampleCount = {
  id: string;
  fibers: number;
  fields: number;
  recountReason: string | null;
  savedAt: string;
  by: string;
};

/** Every fiber count on a visit, oldest first, by sample id (the newest is used). */
export async function listVisitCounts(firmId: string, visitId: string): Promise<Map<string, SampleCount[]>> {
  const out = new Map<string, SampleCount[]>();
  if (!isUuid(visitId)) return out;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("sample_counts")
    .select("id, sample_id, fibers, fields, recount_reason, saved_at, profiles(email, full_name), air_samples!inner(visit_id)")
    .eq("firm_id", firmId)
    .eq("air_samples.visit_id", visitId)
    .order("saved_at");
  if (error) throw new Error(`Could not load the fiber counts: ${error.message}`);
  for (const r of data) {
    const p = r.profiles as unknown as { email: string; full_name: string | null } | null;
    const list = out.get(r.sample_id as string) ?? [];
    list.push({
      id: r.id as string,
      fibers: Number(r.fibers),
      fields: r.fields as number,
      recountReason: r.recount_reason as string | null,
      savedAt: r.saved_at as string,
      by: p ? (p.full_name ?? p.email) : REMOVED_MEMBER,
    });
    out.set(r.sample_id as string, list);
  }
  return out;
}
