import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type Role = "admin" | "reviewer" | "tech";

export type MyFirm = {
  firmId: string;
  firmName: string;
  role: Role;
};

/**
 * The firms the signed-in person belongs to, with their role in each.
 * Row-level security limits the query to their own memberships' firms.
 */
export async function listMyFirms(userId: string): Promise<MyFirm[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("memberships")
    .select("firm_id, role, firms(name)")
    .eq("user_id", userId)
    .eq("active", true)
    .order("created_at");

  if (error) {
    throw new Error(`Could not load your firms: ${error.message}`);
  }

  return data.map((row) => {
    const firm = row.firms as unknown as { name: string } | null;
    if (!firm) {
      throw new Error(`Membership in firm ${row.firm_id} has no firm record`);
    }
    return { firmId: row.firm_id, firmName: firm.name, role: row.role as Role };
  });
}
