import "server-only";
import { createClient } from "@supabase/supabase-js";
import { supabaseUrl } from "@/lib/env";

// A Supabase client with the project's SECRET key: it skips row-level security,
// so it is used ONLY by lib/db/photo-secret.ts (a photo's checked file and its
// record), lib/db/signoff-secret.ts (saved signatures and sign-offs) and
// lib/db/final-report-secret.ts (saving a final report after the server's checks), for
// the writes only the server may make, always after that code has checked the
// session, the firm and the visit with the user's own client.
// Never import this anywhere else, never in browser code, never NEXT_PUBLIC_.
export function createSupabaseSecretClient() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) {
    throw new Error(
      "Missing environment variable SUPABASE_SECRET_KEY. Add it in Vercel (Project → Settings → Environment Variables, Production and Preview) or in .env.local for local development.",
    );
  }
  return createClient(supabaseUrl(), key, { auth: { persistSession: false, autoRefreshToken: false } });
}
