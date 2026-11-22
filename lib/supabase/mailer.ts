import "server-only";
import { createServerClient } from "@supabase/ssr";
import { supabasePublishableKey, supabaseUrl } from "@/lib/env";

/**
 * Sends a OneField sign-in link to any email address.
 *
 * Uses a Supabase client with no cookies, so sending a link to someone else
 * (an invitation) never touches the sender's own sign-in. The link in the email
 * comes from the Supabase email templates and opens /auth/confirm.
 */
export async function sendSignInEmail(email: string): Promise<{ rateLimited: boolean }> {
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

  const { error } = await supabase.auth.signInWithOtp({ email });
  if (error) {
    if (error.status === 429) {
      return { rateLimited: true };
    }
    throw new Error(`Could not send the sign-in email: ${error.message}`);
  }
  return { rateLimited: false };
}
