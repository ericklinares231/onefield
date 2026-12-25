import "server-only";
// Photos on a visit: save one the phone put in the visit's holding folder, or
// remove one. The server opens the held file and checks it's a JPEG or PNG
// with no hidden detail left (GPS, camera, thumbnails); only then does it write
// the real photo and its record itself (photo-secret.ts): the phone can't write
// either, so the check can't be skipped. Removing keeps the record (who, when)
// and deletes the file. Called only by saveFieldEntry (field-save.ts), after
// the session and firm are checked; the visit is checked here with the user's
// own client. The database adds its own checks (migration 20261212000022).

import { hiddenDetailProblem, photoKind } from "@/lib/checks/photo-file";
import { checkShortText } from "@/lib/checks/short-text";
import { checkLaterTime, TIME_PROBLEM_TEXT } from "@/lib/checks/tap-time";
import { isUuid } from "@/lib/checks/uuid";
import type { FieldSaveRequest } from "./field-save-types";
import { entryTime, fail, loadMyOpenVisit, NOT_SAVED_RETRY, type Outcome, type Supabase, retryOutcome } from "./field-save-shared";
import { sameWorkArea } from "./morning-setup";
import { deletePhotoFiles, readIncoming, writePhoto } from "./photo-secret";
import { incomingPath, MAX_PHOTO_BYTES, photoContentType, photoPath } from "./photo-storage";

const BAD_REQUEST = "Something went wrong. Reload the page.";

/**
 * Photos may be taken before check-in (the tech arriving, owner 2026-12-12):
 * up to this long before, with no flag. Older is refused as a likely wrong pick.
 */
export const PHOTO_BEFORE_CHECK_IN_MS = 24 * 60 * 60 * 1000;

export async function savePhoto(supabase: Supabase, firmId: string, userId: string, r: Extract<FieldSaveRequest, { type: "save-photo" }>): Promise<Outcome> {
  if (!isUuid(r.photoId)) return fail(BAD_REQUEST, "bad id");
  if (r.kind !== "jpeg" && r.kind !== "png") return fail(BAD_REQUEST, "bad kind");

  // A retry of a photo that already reached the server.
  const { data: existing, error: existsError } = await supabase.from("visit_photos").select("where_on_site, work_area").eq("firm_id", firmId).eq("id", r.photoId).maybeSingle();
  if (existsError) return fail(NOT_SAVED_RETRY, existsError.message);
  // The work area is matched like the save does (case and spacing don't count).
  const area = (a: unknown) => (typeof a === "string" ? a.trim().replace(/\s+/g, " ").toLowerCase() : null);
  if (existing) return retryOutcome({ ...existing, work_area: area(existing.work_area) }, { where_on_site: r.whereOnSite, work_area: area(r.workArea) }, "photo");

  const visit = await loadMyOpenVisit(supabase, firmId, r.visitId, userId);
  if ("ok" in visit) return visit;
  const earliestMs = Date.parse(visit.checked_in_at) - PHOTO_BEFORE_CHECK_IN_MS;
  const tooOld = "This photo was taken more than a day before you checked in. Pick a photo from this visit, or change the time.";

  // When it was taken: the photo file's own time, or a time the tech typed with a
  // reason (required without a file time; allowed to change it). The file's
  // own time is always kept for the reviewer.
  let fileTakenAt: Date | null = null;
  if (r.takenAt !== null) {
    const ms = Date.parse(r.takenAt);
    if (!Number.isFinite(ms)) return fail(BAD_REQUEST, "bad photo time");
    fileTakenAt = new Date(ms);
  }
  let takenAt: Date;
  let laterReason: string | null = null;
  if (r.enteredLater !== null) {
    const t = entryTime(r.tappedAt, r.enteredLater, earliestMs);
    if ("ok" in t) return t.detail === "before-check-in" ? fail(tooOld, t.detail) : t;
    takenAt = t.at;
    laterReason = t.laterReason;
  } else if (r.takenAt !== null) {
    const t = checkLaterTime(r.takenAt, Date.now(), earliestMs);
    if ("problem" in t) return fail(t.problem === "before-check-in" ? tooOld : TIME_PROBLEM_TEXT[t.problem], t.problem);
    takenAt = t.at;
  } else {
    return fail("Enter the time the photo was taken.", "no time");
  }

  const where = checkShortText(r.whereOnSite, "where on site this photo was taken");
  if (!where.ok) return fail(where.problem, "where on site");

  let workArea: string | null = null;
  if (r.workArea !== null) {
    const { data: briefings, error } = await supabase.from("visit_briefings").select("work_area").eq("firm_id", firmId).eq("visit_id", visit.id);
    if (error) return fail(NOT_SAVED_RETRY, error.message);
    const match = briefings.find((b) => sameWorkArea(b.work_area as string, r.workArea as string));
    if (!match) return fail("Pick one of today's work areas, or \"Not in a work area\".", "unknown work area");
    workArea = match.work_area as string;
  }

  // The held file: the right type, not too big, and nothing hidden left in it.
  const held = incomingPath(firmId, visit.id, r.photoId, r.kind);
  const bytes = await readIncoming(held);
  if (!bytes) return fail("The photo didn't finish uploading. Tap to retry.", "no held file");
  if (bytes.length > MAX_PHOTO_BYTES) {
    await deletePhotoFiles([held]);
    return fail("This photo is too large (over 50 MB).", "too large");
  }
  const contentType = photoContentType(r.kind);
  const problem = photoKind(bytes) === r.kind ? hiddenDetailProblem(bytes, contentType) : "not the stated type";
  if (problem) {
    await deletePhotoFiles([held]);
    return fail("This photo still had hidden details (like location) in it, so it wasn't saved. Reload the page and add it again.", `hidden detail: ${problem}`);
  }

  // Only the server writes the real photo (the checked bytes) and its record.
  const written = await writePhoto(
    {
      id: r.photoId,
      firm_id: firmId,
      job_id: visit.job_id,
      visit_id: visit.id,
      work_area: workArea,
      where_on_site: where.value,
      taken_at: takenAt.toISOString(),
      file_taken_at: fileTakenAt?.toISOString() ?? null,
      entered_later: laterReason !== null,
      later_reason: laterReason,
      content_type: contentType,
      bytes: bytes.length,
      storage_path: photoPath(firmId, visit.id, r.photoId, r.kind),
      created_by: userId,
    },
    bytes,
  );
  if (!written.ok && written.code !== "23505") {
    if (written.code === "42501") return fail("You've checked out of this visit, so it can't take new entries.", written.message);
    if (written.code === "conflict") return fail("This photo was already saved with a different picture. Reload the page and add it as a new photo.", written.message);
    return fail(NOT_SAVED_RETRY, written.message);
  }
  await deletePhotoFiles([held]); // a leftover is cleared at check-out
  return { ok: true };
}

export async function removePhoto(supabase: Supabase, firmId: string, userId: string, r: Extract<FieldSaveRequest, { type: "remove-photo" }>): Promise<Outcome> {
  if (!isUuid(r.photoId)) return fail(BAD_REQUEST, "bad id");
  const visit = await loadMyOpenVisit(supabase, firmId, r.visitId, userId);
  if ("ok" in visit) return visit;

  // Marks the record removed as the signed-in person (the database checks it's
  // theirs and the visit is open; safe to repeat), then the server deletes the file.
  const { data: path, error } = await supabase.rpc("remove_visit_photo", { p_photo: r.photoId });
  if (error) {
    if (error.code === "42501") return fail("Only the person who took a photo can delete it, while the visit is open.", error.message);
    return fail(NOT_SAVED_RETRY, error.message);
  }
  if (typeof path !== "string" || !path.startsWith(`${firmId}/${visit.id}/`)) return fail(NOT_SAVED_RETRY, "unexpected path returned");
  if (!(await deletePhotoFiles([path]))) return fail(NOT_SAVED_RETRY, "file not deleted");
  return { ok: true };
}
