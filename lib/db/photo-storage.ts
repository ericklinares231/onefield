// Where a visit's photos are stored, in the private "visit-photos" bucket
// (migration 20261212000022):
// - "incoming/<firm id>/<visit id>/<photo id>.jpg|png": the holding folder the
//   phone uploads to; only the uploader can see it, and it's cleared at check-out.
// - "<firm id>/<visit id>/<photo id>.jpg|png": the real photo, written only by
//   the server after it checks the file has nothing hidden left.

export const PHOTO_BUCKET = "visit-photos";
/** Same limit as the storage bucket (50 MB). */
export const MAX_PHOTO_BYTES = 50 * 1024 * 1024;

export const photoContentType = (kind: "jpeg" | "png") => (kind === "png" ? "image/png" : "image/jpeg");

const file = (photoId: string, kind: "jpeg" | "png") => `${photoId}.${kind === "png" ? "png" : "jpg"}`;

export function photoPath(firmId: string, visitId: string, photoId: string, kind: "jpeg" | "png"): string {
  return `${firmId}/${visitId}/${file(photoId, kind)}`;
}

export const incomingPrefix = (firmId: string, visitId: string) => `incoming/${firmId}/${visitId}`;

export function incomingPath(firmId: string, visitId: string, photoId: string, kind: "jpeg" | "png"): string {
  return `${incomingPrefix(firmId, visitId)}/${file(photoId, kind)}`;
}

/** "3.2 MB", or "40 KB" under 1 MB (never "0.0 MB" or "1024 KB"). */
export function fileSize(bytes: number): string {
  const kb = Math.max(1, Math.round(bytes / 1024));
  return kb < 1024 ? `${kb} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
