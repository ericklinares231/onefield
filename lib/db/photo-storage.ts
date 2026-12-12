// Where a visit's photos are stored: "<firm id>/<visit id>/<photo id>.jpg|png"
// in the private "visit-photos" bucket (migration 20261212000022). Shared by
// the phone (upload) and the server (check, remove, signed links).

export const PHOTO_BUCKET = "visit-photos";
/** Same limit as the storage bucket (50 MB). */
export const MAX_PHOTO_BYTES = 50 * 1024 * 1024;

export const photoContentType = (kind: "jpeg" | "png") => (kind === "png" ? "image/png" : "image/jpeg");

export function photoPath(firmId: string, visitId: string, photoId: string, kind: "jpeg" | "png"): string {
  return `${firmId}/${visitId}/${photoId}.${kind === "png" ? "png" : "jpg"}`;
}
