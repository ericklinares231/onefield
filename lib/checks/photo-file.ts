// Photo files: cut every piece of hidden detail (GPS, camera, thumbnails,
// comments, text) out of a JPEG or PNG without re-drawing it, so the picture
// stays full size and untouched. Only the "which way is up" setting is kept
// (rewritten from scratch), plus the colour profile and Adobe colour flag.
// The time the photo was taken is read before the details are dropped. The
// phone runs cleanPhoto before upload; the server runs hiddenDetailProblem on
// the stored file before the record saves. Pure functions on bytes; nothing is guessed: a
// file that can't be read is refused, and a missing time is null.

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

export const UNREADABLE = "This photo file couldn't be read. Take it again or pick another one.";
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

// --- JPEG ---------------------------------------------------------------------

const ICC = "ICC_PROFILE\0";

function cleanJpeg(b: Uint8Array): Cleaned {
  const r = jpegSegments(b, false);
  if (r.problem) return { ok: false, problem: UNREADABLE };
  const out: Uint8Array[] = [new Uint8Array([0xff, 0xd8])];
  if (r.orientation && r.orientation !== 1) out.push(orientationSegment(r.orientation));
  out.push(...r.keep, new Uint8Array([0xff, 0xd9]));
  return { ok: true, bytes: concat(out), kind: "jpeg", takenAt: r.takenAt };
}

type JpegWalk = { problem: string | null; keep: Uint8Array[]; orientation: number | null; takenAt: PhotoTime | null };

/** The markers a picture needs: frames (SOF0-15), Huffman and arithmetic tables, quantization, restart interval, scan, line count. */
const PICTURE_MARKERS = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc4, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcc, 0xcd, 0xce, 0xcf, 0xda, 0xdb, 0xdc, 0xdd]);

type IccPart = { seg: Uint8Array; seq: number; count: number; data: Uint8Array };

/**
 * A colour profile (possibly split over several APP2 segments) is kept only if it is a
 * real one: parts 1..N all present once, the header's size equal to the data, and
 * "acsp" where the ICC standard puts it. Anything else could carry text.
 */
function realIcc(parts: IccPart[]): boolean {
  if (parts.length === 0) return true;
  const n = parts[0].count;
  if (n < 1 || parts.length !== n || parts.some((p) => p.count !== n)) return false;
  const sorted = [...parts].sort((a, b) => a.seq - b.seq);
  if (sorted.some((p, k) => p.seq !== k + 1)) return false;
  const data = concat(sorted.map((p) => p.data));
  if (data.length < 132) return false;
  const size = ((data[0] << 24) | (data[1] << 16) | (data[2] << 8) | data[3]) >>> 0;
  return size === data.length && ascii(data, 36, 4) === "acsp";
}

/**
 * Walks a JPEG's segments. Keeps the picture data and the colour profile, drops
 * every other APPn segment and comments, and stops at the end-of-image marker
 * (anything after it is dropped). In `strict` mode (the server check) any
 * dropped piece is a problem, except the orientation-only segment this file writes.
 */
function jpegSegments(b: Uint8Array, strict: boolean): JpegWalk {
  const walk: JpegWalk = { problem: null, keep: [], orientation: null, takenAt: null };
  const bad = (p: string): JpegWalk => ({ ...walk, problem: p });
  let i = 2;
  let sawImage = false;
  const icc: IccPart[] = [];
  while (i < b.length) {
    if (b[i] !== 0xff) return bad("bytes between segments");
    while (b[i] === 0xff) i++;
    const m = b[i++];
    if (m === undefined) return bad("cut off");
    if (m === 0xd9) {
      if (!sawImage) return bad("no picture data");
      if (strict && i !== b.length) return bad("data after the end of the picture");
      if (!realIcc(icc)) {
        if (strict) return bad("hidden details (not a real colour profile)");
        const fake = new Set(icc.map((p) => p.seg));
        walk.keep = walk.keep.filter((k) => !fake.has(k));
      }
      return walk;
    }
    if ((m >= 0xd0 && m <= 0xd7) || m === 0x01 || m === 0xd8) return bad("unexpected marker");
    if (i + 2 > b.length) return bad("cut off");
    const len = (b[i] << 8) | b[i + 1];
    if (len < 2 || i + len > b.length) return bad("bad segment length");
    const seg = b.subarray(i - 2, i + len);
    const body = b.subarray(i + 2, i + len);
    i += len;
    if (m >= 0xe0 && m <= 0xef) {
      // The colour profile, and Adobe's colour-transform flag (without it some JPEGs show wrong colours).
      if (m === 0xe2 && ascii(body, 0, ICC.length) === ICC && body.length > ICC.length + 2) {
        icc.push({ seg, seq: body[ICC.length], count: body[ICC.length + 1], data: body.subarray(ICC.length + 2) });
        walk.keep.push(seg);
        continue;
      }
      if (m === 0xee && ascii(body, 0, 5) === "Adobe" && len === 14) {
        walk.keep.push(seg);
        continue;
      }
      if (m === 0xe1 && ascii(body, 0, 6) === "Exif\0\0") {
        const exif = readExif(body.subarray(6));
        if (strict) {
          if (!exif.onlyOrientation) return bad("hidden details (Exif)");
          walk.keep.push(seg);
          continue;
        }
        walk.orientation ??= exif.orientation;
        walk.takenAt ??= exif.takenAt;
        continue;
      }
      if (strict) return bad(`hidden details (APP${m - 0xe0})`);
      continue;
    }
    if (m === 0xfe) {
      if (strict) return bad("a comment");
      continue;
    }
    // Rare or reserved markers (JPGn, DHP, EXP…) can carry any bytes: never kept.
    if (!PICTURE_MARKERS.has(m)) {
      if (strict) return bad(`hidden details (marker ${m.toString(16).toUpperCase()})`);
      continue;
    }
    walk.keep.push(seg);
    if (m === 0xda) {
      // Picture data runs until the next marker that isn't a stuffed byte or a restart.
      sawImage = true;
      const start = i;
      while (i < b.length && !(b[i] === 0xff && i + 1 < b.length && b[i + 1] !== 0x00 && !(b[i + 1] >= 0xd0 && b[i + 1] <= 0xd7))) i++;
      if (i >= b.length) return bad("cut off");
      walk.keep.push(b.subarray(start, i));
    }
  }
  return bad("no end of picture");
}

/** A minimal Exif segment holding only the orientation (big-endian TIFF, one entry). */
function orientationSegment(orientation: number): Uint8Array {
  // Header (8) + entry count (2) + one entry: tag 0x0112, SHORT, count 1, value (12) + next-IFD 0 (4) = 26 bytes.
  const tiff = [0x4d, 0x4d, 0x00, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, orientation, 0, 0, 0, 0, 0, 0];
  const payload = [...Array.from("Exif\0\0", (c) => c.charCodeAt(0)), ...tiff];
  const len = payload.length + 2;
  return new Uint8Array([0xff, 0xe1, len >> 8, len & 0xff, ...payload]);
}

type Exif = { orientation: number | null; takenAt: PhotoTime | null; onlyOrientation: boolean };

/** Reads the orientation and the time taken from a TIFF block; anything unreadable is null. */
function readExif(t: Uint8Array): Exif {
  const none: Exif = { orientation: null, takenAt: null, onlyOrientation: false };
  if (t.length < 8) return none;
  const order = ascii(t, 0, 2);
  if (order !== "II" && order !== "MM") return none;
  const le = order === "II";
  const u16 = (o: number) => (o + 2 > t.length ? -1 : le ? t[o] | (t[o + 1] << 8) : (t[o] << 8) | t[o + 1]);
  const u32 = (o: number) => (o + 4 > t.length ? -1 : le ? (t[o] | (t[o + 1] << 8) | (t[o + 2] << 16) | (t[o + 3] << 24)) >>> 0 : ((t[o] << 24) | (t[o + 1] << 16) | (t[o + 2] << 8) | t[o + 3]) >>> 0);
  if (u16(2) !== 42) return none;

  const entries = (ifd: number) => {
    const n = u16(ifd);
    if (n < 0 || n > 500) return [];
    const list: { tag: number; type: number; count: number; at: number }[] = [];
    for (let k = 0; k < n; k++) {
      const e = ifd + 2 + k * 12;
      if (e + 12 > t.length) return [];
      list.push({ tag: u16(e), type: u16(e + 2), count: u32(e + 4), at: e + 8 });
    }
    return list;
  };
  const text = (e: { type: number; count: number; at: number }) => {
    if (e.type !== 2 || e.count < 1 || e.count > 64) return null;
    const o = e.count <= 4 ? e.at : u32(e.at);
    if (o < 0 || o + e.count > t.length) return null;
    return ascii(t, o, e.count).replace(/\0+$/, "");
  };

  const ifd0 = entries(u32(4));
  const orient = ifd0.find((e) => e.tag === 0x0112 && e.type === 3 && e.count === 1);
  const orientation = orient ? u16(orient.at) : null;
  const pointer = ifd0.find((e) => e.tag === 0x8769);
  let takenAt: PhotoTime | null = null;
  if (pointer) {
    const sub = entries(u32(pointer.at));
    const local = sub.find((e) => e.tag === 0x9003);
    const offset = sub.find((e) => e.tag === 0x9011);
    const l = local ? text(local) : null;
    const off = offset ? text(offset) : null;
    if (l) takenAt = { local: l, offset: off && /^[+-]\d{2}:\d{2}$/.test(off) ? off : null };
  }
  const onlyOrientation = ifd0.length === 1 && orient !== undefined && u32(u32(4) + 2 + 12) === 0 && t.length === 26;
  return { orientation: orientation !== null && orientation >= 1 && orientation <= 8 ? orientation : null, takenAt, onlyOrientation };
}

// --- PNG ----------------------------------------------------------------------

/** Chunks that are picture or colour data; every other one (text, Exif, time) is dropped. */
const PNG_KEEP = new Set(["IHDR", "PLTE", "IDAT", "IEND", "tRNS", "cHRM", "gAMA", "iCCP", "sBIT", "sRGB", "pHYs", "bKGD"]);

/** The sizes the PNG standard sets: a kept chunk of any other size could carry extra bytes. */
const PNG_SIZE: Record<string, (n: number) => boolean> = {
  IHDR: (n) => n === 13,
  IEND: (n) => n === 0,
  PLTE: (n) => n > 0 && n <= 768 && n % 3 === 0,
  gAMA: (n) => n === 4,
  cHRM: (n) => n === 32,
  sRGB: (n) => n === 1,
  pHYs: (n) => n === 9,
  bKGD: (n) => n === 1 || n === 2 || n === 6,
  sBIT: (n) => n >= 1 && n <= 4,
  tRNS: (n) => n <= 256,
};

function cleanPng(b: Uint8Array): Cleaned {
  const r = pngChunks(b, false);
  if (r.problem) return { ok: false, problem: UNREADABLE };
  return { ok: true, bytes: concat([b.subarray(0, 8), ...r.keep]), kind: "png", takenAt: null };
}

function pngChunks(b: Uint8Array, strict: boolean): { problem: string | null; keep: Uint8Array[] } {
  const keep: Uint8Array[] = [];
  let i = 8;
  while (i + 12 <= b.length) {
    const len = ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
    const type = ascii(b, i + 4, 4);
    const end = i + 12 + len;
    if (!/^[A-Za-z]{4}$/.test(type) || end > b.length) return { problem: "bad chunk", keep };
    const sizeOk = PNG_SIZE[type]?.(len) ?? true;
    if (PNG_KEEP.has(type) && !sizeOk) {
      // A picture chunk of the wrong size can't be fixed; a colour extra is dropped.
      if (type[0] === type[0].toUpperCase()) return { problem: "bad chunk", keep };
      if (strict) return { problem: `hidden details (${type} of the wrong size)`, keep };
    } else if (PNG_KEEP.has(type)) keep.push(b.subarray(i, end));
    else if (type[0] === type[0].toUpperCase()) return { problem: `unknown required chunk ${type}`, keep };
    else if (strict) return { problem: `hidden details (${type})`, keep };
    i = end;
    if (type === "IEND") {
      if (strict && i !== b.length) return { problem: "data after the end of the picture", keep };
      return { problem: null, keep };
    }
  }
  return { problem: "no end of picture", keep };
}

// --- helpers ------------------------------------------------------------------

function ascii(b: Uint8Array, at: number, n: number): string {
  let s = "";
  for (let k = at; k < at + n && k < b.length; k++) s += String.fromCharCode(b[k]);
  return s;
}

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}
