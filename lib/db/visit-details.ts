import "server-only";
// Reading visit details (saving goes through field-save.ts). Each save is a
// version; the latest counts, the earlier ones show what was edited and when.

import type { SavedDetails } from "@/lib/checks/visit-details";
import { isUuid } from "@/lib/checks/uuid";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type DetailsVersion = SavedDetails & {
  id: string;
  version: number;
  replaces: string | null;
  reportDate: string;
  at: string;
  savedAt: string;
};

const COLUMNS =
  "id, version, replaces, report_date, address, on_site_from, on_site_to, lunch_minutes, mileage, expenses, utc_offset_minutes, at, saved_at";

/** "06:00:00" from the database → "06:00". */
const clock = (t: string) => t.slice(0, 5);

/** Every version of a visit's details, oldest first (the last one counts). */
export async function getVisitDetails(firmId: string, visitId: string): Promise<DetailsVersion[]> {
  if (!isUuid(visitId)) return [];
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("visit_details")
    .select(COLUMNS)
    .eq("firm_id", firmId)
    .eq("visit_id", visitId)
    .order("version");
  if (error) throw new Error(`Could not load the visit details: ${error.message}`);
  return data.map((r) => {
    const from = clock(r.on_site_from);
    const to = clock(r.on_site_to);
    const [fh, fm] = from.split(":").map(Number);
    const [th, tm] = to.split(":").map(Number);
    return {
      id: r.id,
      version: r.version,
      replaces: r.replaces,
      reportDate: r.report_date,
      address: r.address,
      from,
      to,
      lunch: r.lunch_minutes,
      mileage: Number(r.mileage),
      expenses: Number(r.expenses),
      workedMinutes: th * 60 + tm - (fh * 60 + fm) - r.lunch_minutes,
      utcOffsetMinutes: r.utc_offset_minutes,
      at: r.at,
      savedAt: r.saved_at,
    };
  });
}

/** Which of these visits have their details filled in. */
export async function visitsWithDetails(firmId: string, visitIds: string[]): Promise<Set<string>> {
  const ids = visitIds.filter(isUuid);
  if (ids.length === 0) return new Set();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("visit_details").select("visit_id").eq("firm_id", firmId).in("visit_id", ids);
  if (error) throw new Error(`Could not check the visit details: ${error.message}`);
  return new Set(data.map((r) => r.visit_id as string));
}

export type LatestDetails = { reportDate: string; from: string; to: string; lunch: number };

/** The latest saved details (highest version) for each of these visits that has any. */
export async function latestDetailsFor(firmId: string, visitIds: string[]): Promise<Map<string, LatestDetails>> {
  const ids = visitIds.filter(isUuid);
  const latest = new Map<string, LatestDetails & { version: number }>();
  if (ids.length === 0) return latest;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("visit_details")
    .select("visit_id, version, report_date, on_site_from, on_site_to, lunch_minutes")
    .eq("firm_id", firmId)
    .in("visit_id", ids);
  if (error) throw new Error(`Could not load the visit details: ${error.message}`);
  for (const r of data) {
    const seen = latest.get(r.visit_id);
    if (seen && seen.version > r.version) continue;
    latest.set(r.visit_id, {
      version: r.version,
      reportDate: r.report_date,
      from: clock(r.on_site_from),
      to: clock(r.on_site_to),
      lunch: r.lunch_minutes,
    });
  }
  return latest;
}
