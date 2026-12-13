import "server-only";
// Records that a signed copy was sent (never to whom: the person's own phone or
// email app sends it), and lists them, with the signed-in person's own client
// (row-level security: the firm's reviewers and admins, as themselves).

import { createSupabaseServerClient } from "@/lib/supabase/server";

export type ShareMethod = "share_sheet" | "email_app";
export type ReportShare = { id: string; signoffId: string; sharedAt: string; method: ShareMethod; by: string };

export async function recordShare(firmId: string, signoffId: string, userId: string, method: ShareMethod): Promise<{ ok: true } | { ok: false; message: string }> {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("report_shares").insert({ firm_id: firmId, signoff_id: signoffId, shared_by: userId, method });
  if (error) return { ok: false, message: error.code === "42501" ? "Only the firm's reviewers and admins send signed reports." : `Not recorded: ${error.message}` };
  return { ok: true };
}

/** The sends of these sign-offs, newest first. */
export async function listShares(firmId: string, signoffIds: string[]): Promise<ReportShare[]> {
  if (signoffIds.length === 0) return [];
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("report_shares")
    .select("id, signoff_id, shared_at, method, profiles!report_shares_shared_by_fkey(full_name)")
    .eq("firm_id", firmId)
    .in("signoff_id", signoffIds)
    .order("shared_at", { ascending: false });
  if (error) throw new Error(`Could not load what was sent: ${error.message}`);
  return data.map((r) => {
    const p = r.profiles as { full_name: string | null } | { full_name: string | null }[] | null;
    const name = (Array.isArray(p) ? p[0] : p)?.full_name?.trim();
    return { id: r.id, signoffId: r.signoff_id, sharedAt: r.shared_at, method: r.method as ShareMethod, by: name || "Someone in the office" };
  });
}
