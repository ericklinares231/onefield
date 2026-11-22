import "server-only";
import { notFound } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type Role = "admin" | "reviewer" | "tech";

export const ROLES: readonly Role[] = ["admin", "reviewer", "tech"];

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

export type MyFirm = {
  firmId: string;
  firmName: string;
  role: Role;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
    if (!isRole(row.role)) {
      throw new Error(`Membership in firm ${row.firm_id} has an unknown role`);
    }
    return { firmId: row.firm_id, firmName: firm.name, role: row.role };
  });
}

/**
 * The signed-in person's firm, if they hold one of the given roles in it.
 * Anything else (bad id, not a member, wrong role) shows "page not found",
 * so nobody learns whether another firm exists.
 */
export async function requireFirmRole(
  userId: string,
  firmId: string,
  roles: readonly Role[],
): Promise<MyFirm> {
  if (!UUID.test(firmId)) {
    notFound();
  }
  const firm = (await listMyFirms(userId)).find((f) => f.firmId === firmId);
  if (!firm || !roles.includes(firm.role)) {
    notFound();
  }
  return firm;
}
