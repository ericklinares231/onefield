// Photo files: cut every piece of hidden detail (GPS, camera, thumbnails,
// comments, text) out of a JPEG or PNG without re-drawing it, so the picture
// stays full size and untouched. Only the "which way is up" setting is kept
// (rewritten from scratch), plus the colour profile and Adobe colour flag.
// The time the photo was taken is read before the details are dropped. The
// phone runs cleanPhoto before upload; the server runs hiddenDetailProblem on
// the stored file before the record saves. What's left by design (only a file
// deliberately crafted to hide data could use it; a phone never does): the
// picture data itself, a real colour profile's own tag text, and the values of
// fixed-size PNG colour chunks (security reviews 2026-12-13). Pure functions on bytes; nothing is guessed: a
// file that can't be read is refused, and a missing time is null.

import { ascii } from "./photo-bytes";
import { cleanJpeg, jpegSegments } from "./photo-jpeg";
import { cleanPng, pngChunks } from "./photo-png";

export type PhotoKind = "jpeg" | "png" | "heic";

/** What kind of picture the bytes are (by their first bytes, never the file name). */
export function photoKind(b: Uint8Array): PhotoKind | null {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg";
  if (b.length > 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((x, i) => b[i] === x)) return "png";
  if (b.length > 12 && ascii(b, 4, 4) === "ftyp" && ["heic", "heix", "hevc", "heim", "heis", "mif1", "msf1"].includes(ascii(b, 8, 4))) return "heic";
  return null;
}

/** The photo's own time: the camera's local clock reading, and its UTC offset when the file has one. */
export type PhotoTime = { local: string; offset: string | null };

export type Cleaned = { ok: true; bytes: Uint8Array; kind: "jpeg" | "png"; takenAt: PhotoTime | null } | { ok: false; problem: string };

export { UNREADABLE } from "./photo-bytes";
export const HEIC_PROBLEM =
  "This photo can't be read here. Tap \"Take or pick a photo\" and take it with the camera. If it keeps happening: iPhone Settings > Camera > Formats > Most Compatible.";

export function cleanPhoto(b: Uint8Array): Cleaned {
  const kind = photoKind(b);
  if (kind === "heic") return { ok: false, problem: HEIC_PROBLEM };
  if (kind === "jpeg") return cleanJpeg(b);
  if (kind === "png") return cleanPng(b);
  return { ok: false, problem: "Only photos (JPEG or PNG) can be added." };
}

/** Server check: null when the file is a JPEG or PNG with no hidden detail left; otherwise why not. */
export function hiddenDetailProblem(b: Uint8Array, contentType: string): string | null {
  const kind = photoKind(b);
  if (contentType === "image/jpeg" && kind === "jpeg") return jpegSegments(b, true).problem;
  if (contentType === "image/png" && kind === "png") return pngChunks(b, true).problem;
  return "not a JPEG or PNG of the stated type";
}

/** The photo's time as an exact moment. Without an offset in the file, the phone's own time zone is used (`localToMs`). */
export function photoTimeIso(t: PhotoTime, localToMs: (y: number, mo: number, d: number, h: number, mi: number, s: number) => number): string | null {
  const m = /^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})$/.exec(t.local);
  if (!m) return null;
  const [y, mo, d, h, mi, s] = m.slice(1).map(Number);
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || s > 59) return null;
  if (t.offset) {
    const o = /^([+-])(\d{2}):(\d{2})$/.exec(t.offset);
    if (!o) return null;
    const minutes = (o[1] === "-" ? -1 : 1) * (Number(o[2]) * 60 + Number(o[3]));
    return new Date(Date.UTC(y, mo - 1, d, h, mi, s) - minutes * 60_000).toISOString();
  }
  const ms = localToMs(y, mo, d, h, mi, s);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}
