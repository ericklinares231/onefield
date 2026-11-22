"use client";
// Uploads a job document (PDF) from the browser into the firm's private
// storage folder. Returns where it was stored. Throws if the upload fails, so
// the screen can keep the file selected and offer "Try again".
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

export const DOCUMENT_BUCKET = "job-documents";
/** Same limit as the storage bucket (50 MB). */
export const MAX_DOCUMENT_BYTES = 50 * 1024 * 1024;

export async function uploadJobDocument(firmId: string, file: File): Promise<string> {
  const path = `${firmId}/${crypto.randomUUID()}.pdf`;
  const supabase = createSupabaseBrowserClient();
  const { error } = await supabase.storage
    .from(DOCUMENT_BUCKET)
    .upload(path, file, { contentType: "application/pdf", upsert: false });
  if (error) {
    throw new Error(`Upload failed: ${error.message}`);
  }
  return path;
}
