import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { supabasePublishableKey, supabaseUrl } from "@/lib/env";

// A Supabase client for server code (pages, server actions, route handlers).
// It acts as the signed-in user, so row-level security decides what it can see.
// Create a new one for every request; never share one between requests.
export async function createSupabaseServerClient() {
  const cookieStore = await cookies();

  return createServerClient(supabaseUrl(), supabasePublishableKey(), {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // Pages can't set cookies. That's fine: proxy.ts refreshes the
          // session cookie on every request before the page runs.
        }
      },
    },
  });
}
