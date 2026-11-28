"use server";

import { redirect } from "next/navigation";
import { normalizeEmail } from "@/lib/checks/email";
import { sendSignInEmail } from "@/lib/supabase/mailer";

// Sends a one-time sign-in link by email. No passwords are stored by OneField.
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
