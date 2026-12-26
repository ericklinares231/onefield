import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";

// Passwords through Supabase Auth only: the app never stores or reads one.

/** Has the signed-in person set a password on OneField's screen? (migration 20261225000036) */
export async function iHaveAPassword(): Promise<boolean> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("i_have_a_password");
  if (error) throw new Error(`Could not check for a password: ${error.message}`);
  return data === true;
}

export type PasswordResult = { ok: true } | { ok: false; problem: string };

/** Sets or changes the signed-in person's password. */
export async function setMyPassword(password: string): Promise<PasswordResult> {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (!error) {
    // The password already works. If noting it fails, the only effect is that the offer
    // may come back at the next link sign-in, so it isn't shown as a failure.
    const mark = await supabase.rpc("mark_my_password_set");
    if (mark.error) console.error("Password saved, but not noted:", mark.error.message);
    return { ok: true };
  }
  if (error.code === "weak_password") return { ok: false, problem: "That password is too easy to guess or has appeared in a data leak. Pick another one." };
  if (error.code === "same_password") return { ok: false, problem: "That's already your password. Pick a new one." };
  if (error.status === 429) return { ok: false, problem: "Too many tries. Wait a few minutes, then try again." };
  throw new Error(`Could not save the password: ${error.message}`);
}

export type SignInResult = "signed-in" | "wrong" | "rate-limited";

/** Signs in with email and password. "wrong" never says which part was wrong. */
export async function signInWithPassword(email: string, password: string): Promise<SignInResult> {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (!error) return "signed-in";
  if (error.status === 429) return "rate-limited";
  if (error.status === 400) return "wrong";
  throw new Error(`Could not sign in: ${error.message}`);
}
