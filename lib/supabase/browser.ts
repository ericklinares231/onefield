"use client";
// Supabase client for code that runs in the browser (used only for uploading
// files straight to storage, so large PDFs don't pass through our server).
// It acts as the signed-in person: row-level security decides what it may do.
import { createBrowserClient } from "@supabase/ssr";
import { supabasePublishableKey, supabaseUrl } from "@/lib/env";

export function createSupabaseBrowserClient() {
  return createBrowserClient(supabaseUrl(), supabasePublishableKey());
}
