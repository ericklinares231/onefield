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
  const file = () => new Blob([bytes as BlobPart], { type: row.content_type });
  const up = await secret.storage.from(PHOTO_BUCKET).upload(row.storage_path, file(), { contentType: row.content_type, upsert: false });
  if (up.error) {
    if (!/already exists|duplicate/i.test(up.error.message)) return { ok: false, code: null, message: `file: ${up.error.message}` };
    // A retry: the file is already there. A saved photo's file is never replaced (field data is
    // never overwritten): with a record, the retry counts only if it's the same file. Without
    // one, an earlier attempt failed before the record: the file must be exactly the one checked now.
    const [{ data: saved, error: rowError }, { data: stored, error: readError }] = await Promise.all([
      secret.from("visit_photos").select("id, storage_path").eq("id", row.id).maybeSingle(),
      secret.storage.from(PHOTO_BUCKET).download(row.storage_path),
    ]);
    if (rowError) return { ok: false, code: null, message: `record: ${rowError.message}` };
    if (readError || !stored) return { ok: false, code: null, message: `file: ${readError?.message ?? "missing"}` };
    const same = Buffer.from(await stored.arrayBuffer()).equals(Buffer.from(bytes));
    if (saved) return same && saved.storage_path === row.storage_path ? { ok: false, code: "23505", message: "already saved" } : { ok: false, code: "conflict", message: "a saved photo with this id has another file" };
    if (!same) {
      const re = await secret.storage.from(PHOTO_BUCKET).update(row.storage_path, file(), { contentType: row.content_type });
      if (re.error) return { ok: false, code: null, message: `file: ${re.error.message}` };
    }
  }
  const { error } = await secret.from("visit_photos").insert(row);
  if (error?.code === "23505") {
    // "Already saved" only if the saved record is this very photo (same place); an id used by
    // another photo is a conflict, never a false "Saved".
    const { data: other } = await secret.from("visit_photos").select("storage_path").eq("id", row.id).maybeSingle();
    if (other?.storage_path !== row.storage_path) {
      await deletePhotoFiles([row.storage_path]);
      return { ok: false, code: "conflict", message: "this photo id is used by another photo" };
    }
  }
  if (error) {
    // No record means no photo: the file just written goes too (a record that already exists keeps its file).
    if (error.code !== "23505") await deletePhotoFiles([row.storage_path]);
    return { ok: false, code: error.code, message: error.message };
  }
  return { ok: true };
}

/** Deletes files by path (a removed photo's file, or holding files); failures are logged, not shown. */
export async function deletePhotoFiles(paths: string[]): Promise<boolean> {
  if (paths.length === 0) return true;
  const { error } = await createSupabaseSecretClient().storage.from(PHOTO_BUCKET).remove(paths);
  if (error) console.error(`Could not delete photo files: ${error.message}`);
  return !error;
}

/** When the office removes someone: deletes the held (never saved) photos of their open visits in this firm. */
export async function clearIncomingOfMember(firmId: string, userId: string): Promise<void> {
  const { data, error } = await createSupabaseSecretClient().from("visits").select("id").eq("firm_id", firmId).eq("user_id", userId).is("checked_out_at", null);
  if (error) return console.error(`Could not list the open visits: ${error.message}`);
  for (const v of data) await clearIncoming(firmId, v.id as string);
}

/** At check-out: deletes whatever is left in the visit's holding folder (photos picked but never saved). */
export async function clearIncoming(firmId: string, visitId: string): Promise<void> {
  const prefix = incomingPrefix(firmId, visitId);
  const { data, error } = await createSupabaseSecretClient().storage.from(PHOTO_BUCKET).list(prefix, { limit: 1000 });
  if (error) return console.error(`Could not list unsaved photos: ${error.message}`);
  await deletePhotoFiles(data.map((f) => `${prefix}/${f.name}`));
}

/**
 * At check-out: deletes every file in the visit's photo folder that isn't a saved, not
 * removed photo: removed photos' files (the app deletes them right away; this also covers
 * one marked removed some other way) and any file left by a save that failed before its record.
 */
export async function clearUnusedPhotoFiles(firmId: string, visitId: string): Promise<void> {
  const secret = createSupabaseSecretClient();
  const folder = `${firmId}/${visitId}`;
  const [{ data: files, error: listError }, { data: rows, error: rowError }] = await Promise.all([
    secret.storage.from(PHOTO_BUCKET).list(folder, { limit: 1000 }),
    secret.from("visit_photos").select("storage_path").eq("firm_id", firmId).eq("visit_id", visitId).is("removed_at", null),
  ]);
  if (listError || rowError) return console.error(`Could not check the visit's photo files: ${(listError ?? rowError)?.message}`);
  const live = new Set(rows.map((r) => r.storage_path as string));
  await deletePhotoFiles(files.map((f) => `${folder}/${f.name}`).filter((path) => !live.has(path)));
}
