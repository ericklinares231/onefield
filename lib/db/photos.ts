import "server-only";
// Reading a visit's photos, with a short-lived link to open each one (storage
// is private). Row-level security decides who sees what: the office sees the
// firm's, a tech their own. Removed photos are listed (who, when) without a link.

import { isUuid } from "@/lib/checks/uuid";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { REMOVED_MEMBER } from "./dashboard";
import { PHOTO_BUCKET } from "./photo-storage";

/** How long a photo's link works (seconds). */
const LINK_SECONDS = 10 * 60;

export type VisitPhoto = {
  id: string;
  workArea: string | null;
  whereOnSite: string;
  takenAt: string;
  /** The photo file's own time (null when it had none); differs from takenAt when the tech changed it. */
  fileTakenAt: string | null;
  enteredLater: boolean;
  laterReason: string | null;
  bytes: number;
  createdBy: string;
  by: string;
  removed: { at: string; by: string } | null;
  /** Null for a removed photo, or when the link couldn't be made. */
  url: string | null;
};

type Person = { email: string; full_name: string | null } | null;
const name = (p: Person) => (p ? (p.full_name ?? p.email) : REMOVED_MEMBER);

/** A visit's photos, oldest first. */
export async function listVisitPhotos(firmId: string, visitId: string): Promise<VisitPhoto[]> {
  if (!isUuid(visitId)) return [];
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("visit_photos")
    .select(
      "id, work_area, where_on_site, taken_at, file_taken_at, entered_later, later_reason, bytes, storage_path, created_by, removed_at, taker:profiles!visit_photos_created_by_fkey(email, full_name), remover:profiles!visit_photos_removed_by_fkey(email, full_name)",
    )
    .eq("firm_id", firmId)
    .eq("visit_id", visitId)
    .order("taken_at");
  if (error) throw new Error(`Could not load the photos: ${error.message}`);

  const live = data.filter((r) => r.removed_at === null).map((r) => r.storage_path as string);
  const links = new Map<string, string>();
  if (live.length) {
    const { data: signed, error: signError } = await supabase.storage.from(PHOTO_BUCKET).createSignedUrls(live, LINK_SECONDS);
    if (signError) console.error(`Could not make photo links: ${signError.message}`);
    for (const s of signed ?? []) if (s.path && s.signedUrl) links.set(s.path, s.signedUrl);
  }

  return data.map((r) => ({
    id: r.id as string,
    workArea: r.work_area as string | null,
    whereOnSite: r.where_on_site as string,
    takenAt: r.taken_at as string,
    fileTakenAt: r.file_taken_at as string | null,
    enteredLater: r.entered_later as boolean,
    laterReason: r.later_reason as string | null,
    bytes: r.bytes as number,
    createdBy: r.created_by as string,
    by: name(r.taker as unknown as Person),
    removed: r.removed_at ? { at: r.removed_at as string, by: name(r.remover as unknown as Person) } : null,
    url: r.removed_at ? null : (links.get(r.storage_path as string) ?? null),
  }));
}
