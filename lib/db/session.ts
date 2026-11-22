import "server-only";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type SignedInUser = {
  id: string;
  email: string;
};

/**
 * The signed-in person, checked against Supabase on every call.
 * Anyone not signed in is sent to the login page.
 */
export async function requireUser(): Promise<SignedInUser> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;

  if (error || !claims?.sub) {
    redirect("/login");
  }
  if (typeof claims.email !== "string") {
    throw new Error("The signed-in account has no email address");
  }
  return { id: claims.sub, email: claims.email };
}
