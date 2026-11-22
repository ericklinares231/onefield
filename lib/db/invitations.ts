import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Accepts any open invitations for the signed-in person's email, adding them
 * to those firms. Safe to call on every sign-in; returns how many were accepted.
 */
export async function claimMyInvitations(): Promise<number> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("claim_my_invitations");
  if (error) {
    throw new Error(`Could not accept your invitations: ${error.message}`);
  }
  if (typeof data !== "number") {
    throw new Error("Accepting invitations returned an unexpected result");
  }
  return data;
}
