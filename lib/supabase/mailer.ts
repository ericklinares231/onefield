import "server-only";
import { createServerClient } from "@supabase/ssr";
import { appUrl, supabasePublishableKey, supabaseUrl } from "@/lib/env";

/**
 * Sends a OneField sign-in link to any email address.
 *
 * Uses a Supabase client with no cookies, so sending a link to someone else
 * (an invitation) never touches the sender's own sign-in. The link in the email
 * comes from the Supabase email templates ({{ .RedirectTo }}/auth/confirm, see
 * docs/launch/sign-in-rules.md).
 *
 * opensOn:
 * - "this-copy": the link opens on the copy of the app it was requested from
 *   (live, a preview, or the owner's Mac). Used by the login page.
 * - "live": the link opens on the live app (Supabase's Site URL). Used for
 *   invitations, because the person invited isn't on the admin's computer.
 */
export async function sendSignInEmail(email: string, opensOn: "this-copy" | "live"): Promise<{ rateLimited: boolean }> {
  const supabase = createServerClient(supabaseUrl(), supabasePublishableKey(), {
    cookies: {
      getAll() {
        return [];
      },
      setAll() {
        // Deliberately not stored: this client never holds a session.
      },
    },
  });

  const options = opensOn === "this-copy" ? { emailRedirectTo: appUrl() } : undefined;
  const { error } = await supabase.auth.signInWithOtp({ email, options });
  if (error) {
    if (error.status === 429) {
      return { rateLimited: true };
    }
    throw new Error(`Could not send the sign-in email: ${error.message}`);
  }
  return { rateLimited: false };
}
