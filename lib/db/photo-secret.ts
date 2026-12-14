import "server-only";
// The only writes made with the secret key (lib/supabase/secret.ts): a photo's
// checked file and its record, and clearing unsaved uploads. The phone can only
// put a photo in its visit's holding folder ("incoming/…"); the server checks
// it there and alone writes the real photo and its record, so the hidden-detail
// check can't be skipped (security review 2026-12-12). Callers have already
// checked the session, the firm and that the visit is the person's own (open).

import { createSupabaseSecretClient } from "@/lib/supabase/secret";
import { PHOTO_BUCKET, incomingPrefix } from "./photo-storage";

export type PhotoRow = {
  id: string;
  firm_id: string;
  job_id: string;
  visit_id: string;
  work_area: string | null;
  where_on_site: string;
  taken_at: string;
  file_taken_at: string | null;
  entered_later: boolean;
  later_reason: string | null;
  content_type: "image/jpeg" | "image/png";
  bytes: number;
  storage_path: string;
  created_by: string;
};

/** The uploaded file in the holding folder, or null when it isn't there. */
export async function readIncoming(path: string): Promise<Uint8Array | null> {
  const { data, error } = await createSupabaseSecretClient().storage.from(PHOTO_BUCKET).download(path);
  if (error || !data) return null;
  return new Uint8Array(await data.arrayBuffer());
}

/** Writes the checked bytes (not the holding file, which could change) to the photo's real place, then its record. */
export async function writePhoto(row: PhotoRow, bytes: Uint8Array): Promise<{ ok: true } | { ok: false; code: string | null; message: string }> {
  const secret = createSupabaseSecretClient();
  const up = await secret.storage
    .from(PHOTO_BUCKET)
    .upload(row.storage_path, new Blob([bytes as BlobPart], { type: row.content_type }), { contentType: row.content_type, upsert: false });
  if (up.error) {
    if (!/already exists|duplicate/i.test(up.error.message)) return { ok: false, code: null, message: `file: ${up.error.message}` };
    // A retry: an earlier attempt wrote the file but not the record. Make sure the stored
    // file is exactly the one just checked (the tech may have picked again in between).
    const { data: stored, error: readError } = await secret.storage.from(PHOTO_BUCKET).download(row.storage_path);
    if (readError || !stored) return { ok: false, code: null, message: `file: ${readError?.message ?? "missing"}` };
    if (!Buffer.from(await stored.arrayBuffer()).equals(Buffer.from(bytes))) {
      const re = await secret.storage.from(PHOTO_BUCKET).update(row.storage_path, new Blob([bytes as BlobPart], { type: row.content_type }), { contentType: row.content_type });
      if (re.error) return { ok: false, code: null, message: `file: ${re.error.message}` };
    }
  }
  const { error } = await secret.from("visit_photos").insert(row);
  if (error) return { ok: false, code: error.code, message: error.message };
  return { ok: true };
}

/** Deletes files by path (a removed photo's file, or holding files); failures are logged, not shown. */
export async function deletePhotoFiles(paths: string[]): Promise<boolean> {
  if (paths.length === 0) return true;
  const { error } = await createSupabaseSecretClient().storage.from(PHOTO_BUCKET).remove(paths);
  if (error) console.error(`Could not delete photo files: ${error.message}`);
  return !error;
}

/** At check-out: deletes whatever is left in the visit's holding folder (photos picked but never saved). */
export async function clearIncoming(firmId: string, visitId: string): Promise<void> {
  const prefix = incomingPrefix(firmId, visitId);
  const { data, error } = await createSupabaseSecretClient().storage.from(PHOTO_BUCKET).list(prefix, { limit: 1000 });
  if (error) return console.error(`Could not list unsaved photos: ${error.message}`);
  await deletePhotoFiles(data.map((f) => `${prefix}/${f.name}`));
}

/**
 * At check-out: deletes the files of photos marked removed on this visit. The app deletes
 * them right away; this also covers a photo marked removed some other way (the database
 * lets the taker mark it, never delete files).
 */
export async function clearRemovedPhotoFiles(firmId: string, visitId: string): Promise<void> {
  const { data, error } = await createSupabaseSecretClient()
    .from("visit_photos")
    .select("storage_path")
    .eq("firm_id", firmId)
    .eq("visit_id", visitId)
    .not("removed_at", "is", null);
  if (error) return console.error(`Could not list removed photos: ${error.message}`);
  await deletePhotoFiles(data.map((r) => r.storage_path as string));
}
