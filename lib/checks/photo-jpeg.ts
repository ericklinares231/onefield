// JPEG cleaning (see photo-file.ts): keeps the picture data, a real colour
// profile and Adobe's colour flag; drops every other APPn segment, comments, rare
// markers and anything after the end of the picture; rewrites "which way is up".
// In strict mode (the server check) any dropped piece is a problem. Pure.

import { ascii, concat, u32be, UNREADABLE } from "./photo-bytes";
import type { Cleaned, PhotoTime } from "./photo-file";

const ICC = "ICC_PROFILE\0";

export function cleanJpeg(b: Uint8Array): Cleaned {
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
 * real one: parts 1..N all present once, the header's size equal to the data, "acsp"
 * where the ICC standard puts it, and every byte after the header and tag table inside
 * one of the listed tags (only up to 3 zero bytes of padding between them). Nothing
 * can be tucked in unlisted space. (A tag's own text, like the profile's name, stays:
 * a phone writes its standard profile there.)
 */
function realIcc(parts: IccPart[]): boolean {
  if (parts.length === 0) return true;
  const n = parts[0].count;
  if (n < 1 || parts.length !== n || parts.some((p) => p.count !== n)) return false;
  const sorted = [...parts].sort((a, b) => a.seq - b.seq);
  if (sorted.some((p, k) => p.seq !== k + 1)) return false;
  const data = concat(sorted.map((p) => p.data));
  if (data.length < 132 || u32be(data, 0) !== data.length || ascii(data, 36, 4) !== "acsp") return false;
  // Bytes 100-127 of the header are reserved: zero in every real profile.
  if (data.subarray(100, 128).some((x) => x !== 0)) return false;
  const tags = u32be(data, 128);
  const tableEnd = 132 + tags * 12;
  if (tags > 200 || tableEnd > data.length) return false;
  const ranges: [number, number][] = [];
  for (let k = 0; k < tags; k++) {
    const at = 132 + k * 12;
    const off = u32be(data, at + 4);
    const size = u32be(data, at + 8);
    if (off < tableEnd || size === 0 || off + size > data.length) return false;
    ranges.push([off, off + size]);
  }
  ranges.sort((a, b) => a[0] - b[0]);
  let covered = tableEnd;
  for (const [from, to] of ranges) {
    if (from > covered) {
      if (from - covered > 3 || data.subarray(covered, from).some((x) => x !== 0)) return false;
    }
    covered = Math.max(covered, to);
  }
  return data.length - covered <= 3 && data.subarray(covered).every((x) => x === 0);
}

/** Segments whose size the JPEG standard fixes (restart interval, line count, frame and scan headers): no room for extra bytes. */
function standardLength(m: number, len: number, body: Uint8Array): boolean {
  if (m === 0xdd || m === 0xdc) return len === 4;
  if (m === 0xda) return len === 6 + 2 * (body[0] ?? 0);
  if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return len === 8 + 3 * (body[5] ?? 0);
  return true;
}

const sameBytes = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, k) => x === b[k]);

/** Adobe's colour-transform flag (APP14): version 100 or 101, standard flags, transform 0-2; nothing else fits in it. */
function realAdobe(body: Uint8Array): boolean {
  if (body.length !== 12 || ascii(body, 0, 5) !== "Adobe") return false;
  const version = (body[5] << 8) | body[6];
  const flags0 = (body[7] << 8) | body[8];
  const flags1 = (body[9] << 8) | body[10];
  return (version === 100 || version === 101) && (flags0 === 0 || flags0 === 0x8000) && flags1 === 0 && body[11] <= 2;
}

/**
 * Walks a JPEG's segments. Keeps the picture data and the colour profile, drops
 * every other APPn segment and comments, and stops at the end-of-image marker
 * (anything after it is dropped). In `strict` mode (the server check) any
 * dropped piece is a problem, except the orientation-only segment this file writes.
 */
export function jpegSegments(b: Uint8Array, strict: boolean): JpegWalk {
  const walk: JpegWalk = { problem: null, keep: [], orientation: null, takenAt: null };
  const bad = (p: string): JpegWalk => ({ ...walk, problem: p });
  let i = 2;
  let sawImage = false;
  const icc: IccPart[] = [];
  let sawExif = false;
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
      if (m === 0xee && realAdobe(body)) {
        walk.keep.push(seg);
        continue;
      }
      if (m === 0xe1 && ascii(body, 0, 6) === "Exif\0\0") {
        const exif = readExif(body.subarray(6));
        if (strict) {
          // Only one Exif block, byte for byte the orientation-only one cleaning writes (no spare bytes).
          if (sawExif || exif.orientation === null || !sameBytes(seg, orientationSegment(exif.orientation))) return bad("hidden details (Exif)");
          sawExif = true;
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
    if (!standardLength(m, len, body)) return bad("bad segment length");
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
