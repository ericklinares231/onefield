"use client";
// Uploads a photo (already cleaned of hidden details by cleanPhoto) from the
// phone into its visit's private folder. Safe to retry: the same photo id goes
// to the same path, and "already there" counts as uploaded. Throws when the
// upload fails, so the screen keeps the photo and offers "tap to retry".
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { PHOTO_BUCKET, photoContentType, photoPath } from "./photo-storage";

export async function uploadVisitPhoto(firmId: string, visitId: string, photoId: string, kind: "jpeg" | "png", bytes: Uint8Array): Promise<void> {
  const supabase = createSupabaseBrowserClient();
  const { error } = await supabase.storage
    .from(PHOTO_BUCKET)
    .upload(photoPath(firmId, visitId, photoId, kind), new Blob([bytes as BlobPart], { type: photoContentType(kind) }), {
      contentType: photoContentType(kind),
      upsert: false,
    });
  if (error && !/already exists|duplicate/i.test(error.message)) throw new Error(`Upload failed: ${error.message}`);
}
