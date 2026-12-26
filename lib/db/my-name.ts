import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** Saves the signed-in person's full name (the database allows only their own). */
export async function saveMyName(userId: string, name: string): Promise<void> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("profiles").update({ full_name: name }).eq("id", userId).select("id");
  if (error) throw new Error(`Could not save your name: ${error.message}`);
  if (!data || data.length !== 1) throw new Error("Could not save your name: your profile wasn't found");
}
