"use server";
// Create or change the signed-in person's password (Supabase Auth stores it).

import { redirect } from "next/navigation";
import { passwordProblem } from "@/lib/checks/password";
import { setMyPassword } from "@/lib/db/password";
import { requireUser } from "@/lib/db/session";

export type SetPasswordState = { problem: string | null };

export async function savePassword(_prev: SetPasswordState, formData: FormData): Promise<SetPasswordState> {
  await requireUser();
  const password = String(formData.get("password") ?? "");
  const again = String(formData.get("again") ?? "");
  const problem = passwordProblem(password, again);
  if (problem) return { problem };
  const r = await setMyPassword(password);
  if (!r.ok) return { problem: r.problem };
  redirect("/?msg=password-saved");
}
