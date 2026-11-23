import "server-only";
// Reading the save log (admins only; the database enforces it). Used to decide
// whether offline mode is needed: how often do field saves fail, and was the
// phone offline when they did?
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type SaveAttempt = {
  id: string;
  who: string;
  action: string;
  ok: boolean;
  error: string | null;
  deviceOnline: boolean | null;
  triedAt: string;
};

export async function listSaveAttempts(firmId: string, limit = 300): Promise<SaveAttempt[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("save_attempts")
    .select("id, action, ok, error, device_online, tried_at, profiles(email, full_name)")
    .eq("firm_id", firmId)
    .order("tried_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`Could not load the save log: ${error.message}`);
  return data.map((r) => {
    const p = r.profiles as unknown as { email: string; full_name: string | null } | null;
    return {
      id: r.id,
      who: p?.full_name ?? p?.email ?? "Unknown",
      action: r.action,
      ok: r.ok,
      error: r.error,
      deviceOnline: r.device_online,
      triedAt: r.tried_at,
    };
  });
}
