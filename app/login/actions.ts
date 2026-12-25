"use server";

import { redirect } from "next/navigation";
import { normalizeEmail } from "@/lib/checks/email";
import { signInWithPassword } from "@/lib/db/password";
import { sendSignInEmail } from "@/lib/supabase/mailer";

// Sends a one-time sign-in link by email. Passwords, when someone has one, are
// stored and checked by Supabase Auth, never by OneField.
// Supabase limits how many sign-in emails can be sent per hour.
export async function sendSignInLink(formData: FormData): Promise<void> {
  const email = normalizeEmail(String(formData.get("email") ?? ""));
  if (!email) {
    redirect("/login?error=email");
  }

  let rateLimited: boolean;
  try {
    ({ rateLimited } = await sendSignInEmail(email, "this-copy"));
  } catch (e) {
    // Shows in the server logs (Vercel → Logs), e.g. a missing APP_URL setting.
    console.error("Sign-in email not sent:", e instanceof Error ? e.message : e);
    redirect("/login?error=send");
  }
  redirect(rateLimited ? "/login?error=rate" : "/login?sent=1");
}

/** Email and password (Supabase Auth). A wrong email or password gets one plain message. */
export async function signInPassword(formData: FormData): Promise<void> {
  const email = normalizeEmail(String(formData.get("email") ?? ""));
  const password = String(formData.get("password") ?? "");
  if (!email || !password) redirect("/login?error=password");
  const r = await signInWithPassword(email, password);
  if (r === "rate-limited") redirect("/login?error=rate-password");
  if (r === "wrong") redirect("/login?error=password");
  redirect("/");
}
