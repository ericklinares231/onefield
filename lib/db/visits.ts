import "server-only";
// Reading visits and their log (saving goes through field-save.ts).
import { isUuid } from "@/lib/checks/uuid";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type OpenVisit = { id: string; firmId: string; jobId: string; checkedInAt: string; jobAddress: string };

/** The signed-in person's open visit anywhere (one at a time), or null. */
export async function getMyOpenVisit(userId: string): Promise<OpenVisit | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("visits")
    .select("id, firm_id, job_id, checked_in_at, jobs(address)")
    .eq("user_id", userId)
    .is("checked_out_at", null)
    .maybeSingle();
  if (error) throw new Error(`Could not load your visit: ${error.message}`);
  if (!data) return null;
  const job = data.jobs as unknown as { address: string } | null;
  return {
    id: data.id,
    firmId: data.firm_id,
    jobId: data.job_id,
    checkedInAt: data.checked_in_at,
    jobAddress: job?.address ?? "another job",
  };
}

export type LogLine = {
  id: string;
  at: string;
  savedAt: string;
  body: string;
  enteredLater: boolean;
  laterReason: string | null;
  /** Said with the Speak button (and checked by the tech) rather than typed. Shown to the reviewer; not printed. */
  spoken: boolean;
};

export async function listVisitLog(firmId: string, visitId: string): Promise<LogLine[]> {
  if (!isUuid(visitId)) return [];
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("visit_log")
    .select("id, at, saved_at, body, entered_later, later_reason, spoken")
    .eq("firm_id", firmId)
    .eq("visit_id", visitId)
    .order("at");
  if (error) throw new Error(`Could not load the visit log: ${error.message}`);
  return data.map((r) => ({
    id: r.id,
    at: r.at,
    savedAt: r.saved_at,
    body: r.body,
    enteredLater: r.entered_later,
    laterReason: r.later_reason,
    spoken: r.spoken,
  }));
}

export type VisitSummary = {
  id: string;
  /** The tech who made the visit. */
  userId: string;
  who: string;
  /** The profile's full name, null when it has none (the daily log needs it). */
  fullName: string | null;
  checkedInAt: string;
  checkedOutAt: string | null;
  checkoutEnteredLater: boolean;
  checkoutReason: string | null;
  lineCount: number;
};

/**
 * A job's visits, newest first (office sees all; a tech sees their own).
 * visit_log has two links to visits (by firm and by job), so the count names
 * the one to follow; without it the database refuses the query.
 */
export async function listJobVisits(firmId: string, jobId: string): Promise<VisitSummary[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("visits")
    .select(
      "id, user_id, checked_in_at, checked_out_at, checkout_entered_later, checkout_reason, profiles(email, full_name), visit_log!visit_log_visit_id_firm_id_fkey(count)",
    )
    .eq("firm_id", firmId)
    .eq("job_id", jobId)
    .order("checked_in_at", { ascending: false });
  if (error) throw new Error(`Could not load the job's visits: ${error.message}`);
  return data.map((v) => {
    const p = v.profiles as unknown as { email: string; full_name: string | null } | null;
    const count = (v.visit_log as unknown as { count: number }[] | null)?.[0]?.count ?? 0;
    return {
      id: v.id,
      userId: v.user_id,
      who: p?.full_name ?? p?.email ?? "Unknown",
      fullName: p?.full_name?.trim() || null,
      checkedInAt: v.checked_in_at,
      checkedOutAt: v.checked_out_at,
      checkoutEnteredLater: v.checkout_entered_later,
      checkoutReason: v.checkout_reason,
      lineCount: count,
    };
  });
}

export async function getVisit(firmId: string, jobId: string, visitId: string): Promise<VisitSummary | null> {
  const visits = await listJobVisits(firmId, jobId);
  return visits.find((v) => v.id === visitId) ?? null;
}
