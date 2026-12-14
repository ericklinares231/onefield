// PNG cleaning (see photo-file.ts): keeps only the picture and colour chunks, at
// their standard sizes, with checked CRCs; drops text, Exif, time and every other
// extra. In strict mode (the server check) any dropped piece is a problem. Pure.

import { ascii, concat, crc32, u32be, UNREADABLE } from "./photo-bytes";
import type { Cleaned } from "./photo-file";

/**
 * Chunks that are picture or colour data; every other one (text, Exif, time) is dropped.
 * Not iCCP: its profile name is free text and its profile is compressed, so it can't be
 * checked here (a screenshot without it shows standard colours).
 */
const PNG_KEEP = new Set(["IHDR", "PLTE", "IDAT", "IEND", "tRNS", "cHRM", "gAMA", "sBIT", "sRGB", "pHYs", "bKGD"]);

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

export function cleanPng(b: Uint8Array): Cleaned {
  const r = pngChunks(b, false);
  if (r.problem) return { ok: false, problem: UNREADABLE };
  return { ok: true, bytes: concat([b.subarray(0, 8), ...r.keep]), kind: "png", takenAt: null };
}

export function pngChunks(b: Uint8Array, strict: boolean): { problem: string | null; keep: Uint8Array[] } {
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
    } else if (PNG_KEEP.has(type)) {
      // The CRC (4 bytes) could carry anything: the server refuses a wrong one; cleaning rewrites it.
      const crc = crc32(b.subarray(i + 4, i + 8 + len));
      if (crc !== u32be(b, i + 8 + len)) {
        if (strict) return { problem: `hidden details (${type} checksum)`, keep };
        const fixed = b.slice(i, end);
        fixed.set([crc >>> 24, (crc >>> 16) & 0xff, (crc >>> 8) & 0xff, crc & 0xff], 8 + len);
        keep.push(fixed);
      } else keep.push(b.subarray(i, end));
    }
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
