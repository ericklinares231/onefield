import "server-only";
// Records that a signed copy was sent (never to whom: the person's own phone or
// email app sends it), and lists them, with the signed-in person's own client
// (row-level security: the firm's reviewers and admins, as themselves).

import { createSupabaseServerClient } from "@/lib/supabase/server";

import type { SendMethod } from "@/lib/send-method";

export type ShareMethod = SendMethod;
export type ReportShare = { id: string; signoffId: string; sharedAt: string; method: ShareMethod; by: string };

export async function recordShare(firmId: string, signoffId: string, userId: string, method: ShareMethod): Promise<{ ok: true } | { ok: false; message: string }> {
  return recordInto("report_shares", firmId, signoffId, userId, method);
}

/** Notes that a signed final report was sent (never to whom). */
export async function recordFinalShare(firmId: string, signoffId: string, userId: string, method: ShareMethod): Promise<{ ok: true } | { ok: false; message: string }> {
  return recordInto("final_report_shares", firmId, signoffId, userId, method);
}

async function recordInto(table: "report_shares" | "final_report_shares", firmId: string, signoffId: string, userId: string, method: ShareMethod): Promise<{ ok: true } | { ok: false; message: string }> {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from(table).insert({ firm_id: firmId, signoff_id: signoffId, shared_by: userId, method });
  if (error) return { ok: false, message: error.code === "42501" ? "Only the firm's reviewers and admins send signed reports." : `Not recorded: ${error.message}` };
  return { ok: true };
}


/** The sends of these signed final reports, newest first. */
export async function listFinalShares(firmId: string, signoffIds: string[]): Promise<ReportShare[]> {
  return listFrom("final_report_shares", "final_report_shares_shared_by_fkey", firmId, signoffIds);
}

/** The sends of these sign-offs, newest first. */
export async function listShares(firmId: string, signoffIds: string[]): Promise<ReportShare[]> {
  return listFrom("report_shares", "report_shares_shared_by_fkey", firmId, signoffIds);
}

async function listFrom(table: "report_shares" | "final_report_shares", byKey: string, firmId: string, signoffIds: string[]): Promise<ReportShare[]> {
  if (signoffIds.length === 0) return [];
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from(table)
    .select(`id, signoff_id, shared_at, method, profiles!${byKey}(full_name)`)
    .eq("firm_id", firmId)
    .in("signoff_id", signoffIds)
    .order("shared_at", { ascending: false });
  if (error) throw new Error(`Could not load what was sent: ${error.message}`);
  type Row = { id: string; signoff_id: string; shared_at: string; method: string; profiles: unknown };
  return (data as unknown as Row[]).map((r) => {
    const p = r.profiles as { full_name: string | null } | { full_name: string | null }[] | null;
    const name = (Array.isArray(p) ? p[0] : p)?.full_name?.trim();
    return { id: r.id, signoffId: r.signoff_id, sharedAt: r.shared_at, method: r.method as ShareMethod, by: name || "Someone in the office" };
  });
}
