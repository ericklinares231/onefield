import "server-only";
// Photos on a visit: save one that's already in storage, or remove one. Before
// a photo saves, the server opens the stored file and checks it's a JPEG or
// PNG with no hidden detail left (GPS, camera, thumbnails); if any is found the
// file is deleted and the save refused. Removing keeps the record (who, when)
// and deletes the file. Called only by saveFieldEntry (field-save.ts). The
// database enforces the same rules (migration 20261212000022).

import { hiddenDetailProblem } from "@/lib/checks/photo-file";
import { checkShortText } from "@/lib/checks/short-text";
import { checkLaterTime, TIME_PROBLEM_TEXT } from "@/lib/checks/tap-time";
import { isUuid } from "@/lib/checks/uuid";
import type { FieldSaveRequest } from "./field-save-types";
import { entryTime, fail, loadMyOpenVisit, NOT_SAVED_RETRY, type Outcome, type Supabase } from "./field-save-shared";
import { sameWorkArea } from "./morning-setup";
import { MAX_PHOTO_BYTES, PHOTO_BUCKET, photoContentType, photoPath } from "./photo-storage";

const BAD_REQUEST = "Something went wrong. Reload the page.";

export async function savePhoto(supabase: Supabase, firmId: string, userId: string, r: Extract<FieldSaveRequest, { type: "save-photo" }>): Promise<Outcome> {
  if (!isUuid(r.photoId)) return fail(BAD_REQUEST, "bad id");
  if (r.kind !== "jpeg" && r.kind !== "png") return fail(BAD_REQUEST, "bad kind");

  // A retry of a photo that already reached the server.
  const { data: existing, error: existsError } = await supabase.from("visit_photos").select("id").eq("firm_id", firmId).eq("id", r.photoId).maybeSingle();
  if (existsError) return fail(NOT_SAVED_RETRY, existsError.message);
  if (existing) return { ok: true };

  const visit = await loadMyOpenVisit(supabase, firmId, r.visitId, userId);
  if ("ok" in visit) return visit;
  const checkedInMs = Date.parse(visit.checked_in_at);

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
    const t = entryTime(r.tappedAt, r.enteredLater, checkedInMs);
    if ("ok" in t) return t;
    takenAt = t.at;
    laterReason = t.laterReason;
  } else if (r.takenAt !== null) {
    const t = checkLaterTime(r.takenAt, Date.now(), checkedInMs);
    if ("problem" in t) {
      if (t.problem === "before-check-in") {
        return fail("This photo's own time is before you checked in. If the camera's clock was wrong, tap Change the time; otherwise pick a photo taken on this visit.", t.problem);
      }
      return fail(TIME_PROBLEM_TEXT[t.problem], t.problem);
    }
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

  // The stored file: the right type, not too big, and nothing hidden left in it.
  const path = photoPath(firmId, visit.id, r.photoId, r.kind);
  const { data: file, error: downloadError } = await supabase.storage.from(PHOTO_BUCKET).download(path);
  if (downloadError || !file) return fail("The photo didn't finish uploading. Tap to retry.", downloadError?.message ?? "no file");
  if (file.size > MAX_PHOTO_BYTES) return fail("This photo is too large (over 50 MB).", "too large");
  const problem = hiddenDetailProblem(new Uint8Array(await file.arrayBuffer()), photoContentType(r.kind));
  if (problem) {
    const { error: removeError } = await supabase.storage.from(PHOTO_BUCKET).remove([path]);
    if (removeError) console.error(`Could not delete a refused photo file: ${removeError.message}`);
    return fail("This photo still had hidden details (like location) in it, so it wasn't saved. Reload the page and add it again.", `hidden detail: ${problem}`);
  }

  const { error } = await supabase.from("visit_photos").insert({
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
    content_type: photoContentType(r.kind),
    bytes: file.size,
    storage_path: path,
  });
  if (!error) return { ok: true };
  if (error.code === "23505") return { ok: true }; // saved by a retry that crossed this one
  if (error.code === "23503" && error.message.includes("not uploaded")) return fail("The photo didn't finish uploading. Tap to retry.", error.message);
  if (error.code === "42501") return fail("You've checked out of this visit, so it can't take new entries.", error.message);
  return fail(NOT_SAVED_RETRY, error.message);
}

export async function removePhoto(supabase: Supabase, firmId: string, userId: string, r: Extract<FieldSaveRequest, { type: "remove-photo" }>): Promise<Outcome> {
  if (!isUuid(r.photoId)) return fail(BAD_REQUEST, "bad id");
  const visit = await loadMyOpenVisit(supabase, firmId, r.visitId, userId);
  if ("ok" in visit) return visit;

  // Marks the record removed (safe to repeat), then deletes the file.
  const { data: path, error } = await supabase.rpc("remove_visit_photo", { p_photo: r.photoId });
  if (error) {
    if (error.code === "42501") return fail("Only the person who took a photo can delete it, while the visit is open.", error.message);
    return fail(NOT_SAVED_RETRY, error.message);
  }
  if (typeof path !== "string") return fail(NOT_SAVED_RETRY, "no path returned");
  const { error: removeError } = await supabase.storage.from(PHOTO_BUCKET).remove([path]);
  if (removeError) return fail(NOT_SAVED_RETRY, `file not deleted: ${removeError.message}`);
  return { ok: true };
}
