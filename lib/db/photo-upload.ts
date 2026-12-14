"use client";
// Uploads a photo (already cleaned of hidden details by cleanPhoto) from the
// phone into its visit's holding folder; the server checks it there and alone
// writes the real photo. Also deletes an upload that was never saved (the tech
// picked a different one). Safe to retry: the same photo id goes to the same
// path, and "already there" counts as uploaded.
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { PHOTO_BUCKET, incomingPath, photoContentType } from "./photo-storage";

/** `retry` false: retrying won't help (checked out, too large, not a photo); the message says what to do. */
export type UploadResult = { ok: true } | { ok: false; retry: boolean; message: string; detail: string };

export async function uploadVisitPhoto(firmId: string, visitId: string, photoId: string, kind: "jpeg" | "png", bytes: Uint8Array): Promise<UploadResult> {
  const supabase = createSupabaseBrowserClient();
  const { error } = await supabase.storage
    .from(PHOTO_BUCKET)
    .upload(incomingPath(firmId, visitId, photoId, kind), new Blob([bytes as BlobPart], { type: photoContentType(kind) }), {
      contentType: photoContentType(kind),
      upsert: false,
    });
  if (!error || /already exists|duplicate/i.test(error.message)) return { ok: true };
  const detail = `Upload failed: ${error.message}`;
  if (/row-level security|unauthorized|403/i.test(error.message)) {
    return { ok: false, retry: false, message: "This visit doesn't take new photos (it was checked out, or you no longer have access to this firm). Reload the page.", detail };
  }
  if (/maximum allowed size|too large|413/i.test(error.message)) return { ok: false, retry: false, message: "This photo is too large (over 50 MB).", detail };
  if (/mime type/i.test(error.message)) return { ok: false, retry: false, message: "Only JPEG or PNG photos can be added.", detail };
  return { ok: false, retry: true, message: "", detail };
}

/** Deletes a photo file that was uploaded but never saved (allowed only while the visit is open and no record points at it). */
export async function deleteUnsavedPhoto(firmId: string, visitId: string, photoId: string, kind: "jpeg" | "png"): Promise<void> {
  const supabase = createSupabaseBrowserClient();
  const { error } = await supabase.storage.from(PHOTO_BUCKET).remove([incomingPath(firmId, visitId, photoId, kind)]);
  if (error) console.error(`Could not delete an unsaved photo: ${error.message}`);
}
