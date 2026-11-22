"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

// Sends a one-time sign-in link by email. No passwords are stored by OneField.
// Supabase limits how often a link can be sent to the same address.
export async function sendSignInLink(formData: FormData): Promise<void> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    redirect("/login?error=email");
  }

  const origin = (await headers()).get("origin");
  if (!origin) {
    throw new Error("Could not tell which web address the sign-in came from");
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: `${origin}/auth/callback` },
  });

  if (error) {
    const reason = error.status === 429 ? "rate" : "send";
    redirect(`/login?error=${reason}`);
  }
  redirect("/login?sent=1");
}
