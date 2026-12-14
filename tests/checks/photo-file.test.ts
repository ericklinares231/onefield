import { createCanvas, loadImage } from "@napi-rs/canvas";
import { describe, expect, it } from "vitest";
import { crc32 } from "@/lib/checks/photo-bytes";
import { cleanPhoto, HEIC_PROBLEM, hiddenDetailProblem, photoKind, photoTimeIso, UNREADABLE } from "@/lib/checks/photo-file";

// Invented photo files, built byte by byte: a phone JPEG with Exif (orientation,
// time taken, a GPS block holding a marker text), XMP, a comment and data after
// the end of the picture. The marker must never survive cleaning.
const SECRET = "LOCATION-38.8977N-77.0365W";
const bytes = (...parts: (number[] | string | Uint8Array)[]) =>
  new Uint8Array(parts.flatMap((p) => (typeof p === "string" ? [...p].map((c) => c.charCodeAt(0)) : [...p])));
const seg = (marker: number, body: Uint8Array) => bytes([0xff, marker, (body.length + 2) >> 8, (body.length + 2) & 0xff], body);
const has = (b: Uint8Array, text: string) => Buffer.from(b).includes(Buffer.from(text));

/** A little-endian TIFF block: IFD0 (orientation, Exif pointer, GPS pointer), Exif IFD (times), GPS IFD (marker text). */
function tiff(o: { orientation?: number; local?: string; offset?: string }): Uint8Array {
  const b: number[] = [];
  const u16 = (v: number) => b.push(v & 0xff, v >> 8);
  const u32 = (v: number) => b.push(v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >> 24) & 0xff);
  const ifd0At = 8;
  const ifd0Entries = 3;
  const exifAt = ifd0At + 2 + ifd0Entries * 12 + 4;
  const exifEntries = 2;
  const gpsAt = exifAt + 2 + exifEntries * 12 + 4;
  const dataAt = gpsAt + 2 + 12 + 4;
  const local = `${o.local ?? "2026:12:12 14:03:22"}\0`;
  const offset = `${o.offset ?? "-05:00"}\0`;
  const secret = `${SECRET}\0`;
  b.push(0x49, 0x49);
  u16(42);
  u32(ifd0At);
  u16(ifd0Entries);
  u16(0x0112); u16(3); u32(1); u16(o.orientation ?? 6); u16(0);
  u16(0x8769); u16(4); u32(1); u32(exifAt);
  u16(0x8825); u16(4); u32(1); u32(gpsAt);
  u32(0);
  u16(exifEntries);
  u16(0x9003); u16(2); u32(local.length); u32(dataAt);
  u16(0x9011); u16(2); u32(offset.length); u32(dataAt + local.length);
  u32(0);
  u16(1);
  u16(0x0002); u16(2); u32(secret.length); u32(dataAt + local.length + offset.length);
  u32(0);
  for (const s of [local, offset, secret]) for (const c of s) b.push(c.charCodeAt(0));
  return new Uint8Array(b);
}

/** A minimal real-shaped colour profile: 128-byte header (size, "acsp" at 36) and no tags. */
function iccProfile(): Uint8Array {
  const p = new Uint8Array(132);
  p[3] = 132; // size, big-endian
  p.set([...("acsp")].map((c) => c.charCodeAt(0)), 36);
  return p;
}

const PICTURE = [
  seg(0xdb, bytes(Array(65).fill(1))), // quantization table
  seg(0xc0, bytes([8, 0, 2, 0, 2, 1, 1, 0x11, 0])), // frame
  seg(0xc4, bytes(Array(20).fill(2))), // Huffman table
  seg(0xda, bytes([1, 1, 0, 0, 0x3f, 0])), // start of scan
  bytes([0x12, 0xff, 0x00, 0x34, 0xff, 0xd0, 0x56]), // picture data, with a stuffed byte and a restart marker
];

function phoneJpeg(o: { orientation?: number; local?: string; offset?: string; exif?: boolean } = {}): Uint8Array {
  return bytes(
    [0xff, 0xd8],
    seg(0xe0, bytes("JFIF\0", [1, 1, 0, 0, 1, 0, 1, 0, 0])),
    ...(o.exif === false ? [] : [seg(0xe1, bytes("Exif\0\0", tiff(o)))]),
    seg(0xe1, bytes("http://ns.adobe.com/xap/1.0/\0", `<x:xmpmeta>${SECRET}</x:xmpmeta>`)),
    seg(0xe2, bytes("ICC_PROFILE\0", [1, 1], iccProfile())),
    seg(0xe2, bytes("MPF\0", [0, 0])),
    seg(0xee, bytes("Adobe", [0, 100, 0, 0, 0, 0, 1])),
    seg(0xfe, bytes(`comment ${SECRET}`)),
    ...PICTURE,
    [0xff, 0xd9],
    bytes(`trailing ${SECRET}`),
  );
}

describe("what kind of photo", () => {
  it("by the first bytes, not the name", () => {
    expect(photoKind(phoneJpeg())).toBe("jpeg");
    expect(photoKind(bytes([0x89], "PNG\r\n\x1a\n", [0, 0, 0, 0]))).toBe("png");
    expect(photoKind(bytes([0, 0, 0, 0x18], "ftypheic", [0, 0, 0, 0]))).toBe("heic");
    expect(photoKind(bytes("%PDF-1.7 not a photo"))).toBeNull();
  });

  it("HEIC is refused with plain words (the phone should send JPEG)", () => {
    expect(cleanPhoto(bytes([0, 0, 0, 0x18], "ftypheic", [0, 0, 0, 0]))).toEqual({ ok: false, problem: HEIC_PROBLEM });
    expect(cleanPhoto(bytes("hello")).ok).toBe(false);
  });
});

describe("cleaning a phone JPEG", () => {
  const original = phoneJpeg();
  const r = cleanPhoto(original);
  if (!r.ok) throw new Error(r.problem);

  it("location, XMP, comment and data after the picture are gone", () => {
    expect(has(original, SECRET)).toBe(true);
    expect(has(r.bytes, SECRET)).toBe(false);
    expect(has(r.bytes, "xmpmeta")).toBe(false);
    expect(has(r.bytes, "MPF")).toBe(false);
    expect(has(r.bytes, "JFIF")).toBe(false);
    expect(r.bytes.slice(-2)).toEqual(new Uint8Array([0xff, 0xd9]));
  });

  it("the picture data and colour profile are kept byte for byte (full size, not re-drawn)", () => {
    for (const p of PICTURE) expect(Buffer.from(r.bytes).includes(Buffer.from(p))).toBe(true);
    expect(has(r.bytes, "ICC_PROFILE")).toBe(true);
    expect(has(r.bytes, "Adobe")).toBe(true); // colour-transform flag: dropping it can shift colours
  });

  it("the time taken is read before the details are dropped", () => {
    expect(r.takenAt).toEqual({ local: "2026:12:12 14:03:22", offset: "-05:00" });
  });

  it("only 'which way is up' stays, and the server check passes it", () => {
    expect(hiddenDetailProblem(r.bytes, "image/jpeg")).toBeNull();
    const again = cleanPhoto(r.bytes);
    expect(again.ok && Buffer.from(again.bytes).equals(Buffer.from(r.bytes))).toBe(true);
  });

  it("the server refuses the original, a wrong type, and data after the picture", () => {
    expect(hiddenDetailProblem(original, "image/jpeg")).toMatch(/hidden details/);
    expect(hiddenDetailProblem(r.bytes, "image/png")).not.toBeNull();
    expect(hiddenDetailProblem(bytes(r.bytes, "x"), "image/jpeg")).toMatch(/after the end/);
  });

  it("an upright photo gets no Exif at all; a photo with no Exif has no time", () => {
    const upright = cleanPhoto(phoneJpeg({ orientation: 1 }));
    expect(upright.ok && has(upright.bytes, "Exif")).toBe(false);
    const noExif = cleanPhoto(phoneJpeg({ exif: false }));
    expect(noExif.ok && noExif.takenAt).toBeNull();
  });

  it("a cut-off file is refused, never half-saved", () => {
    expect(cleanPhoto(original.subarray(0, 120))).toEqual({ ok: false, problem: UNREADABLE });
  });

  it("a real JPEG still opens after cleaning, same size", async () => {
    const canvas = createCanvas(64, 48);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#c33";
    ctx.fillRect(0, 0, 64, 48);
    const real = new Uint8Array(canvas.toBuffer("image/jpeg"));
    const cleaned = cleanPhoto(real);
    if (!cleaned.ok) throw new Error(cleaned.problem);
    expect(hiddenDetailProblem(cleaned.bytes, "image/jpeg")).toBeNull();
    const img = await loadImage(Buffer.from(cleaned.bytes));
    expect([img.width, img.height]).toEqual([64, 48]);
  });
});

describe("cleaning a PNG (screenshots)", () => {
  const chunk = (type: string, data: Uint8Array) => bytes([0, 0, data.length >> 8, data.length & 0xff], type, data, [0, 0, 0, 0]);
  const sig = bytes([0x89], "PNG\r\n\x1a\n");
  const png = bytes(sig, chunk("IHDR", bytes(Array(13).fill(0))), chunk("eXIf", bytes(SECRET)), chunk("tEXt", bytes(`Comment\0${SECRET}`)), chunk("iDOT", bytes([1])), chunk("IDAT", bytes([7, 7, 7])), chunk("IEND", bytes([])), bytes(SECRET));

  it("text, Exif and extras are dropped; picture chunks kept; the server check passes", () => {
    const r = cleanPhoto(png);
    if (!r.ok) throw new Error(r.problem);
    expect(has(r.bytes, SECRET)).toBe(false);
    expect(has(r.bytes, "IDAT")).toBe(true);
    expect(r.takenAt).toBeNull();
    expect(hiddenDetailProblem(r.bytes, "image/png")).toBeNull();
    expect(hiddenDetailProblem(png, "image/png")).toMatch(/hidden details/);
  });

  it("a real PNG still opens after cleaning", async () => {
    const real = new Uint8Array(createCanvas(10, 20).toBuffer("image/png"));
    const r = cleanPhoto(real);
    if (!r.ok) throw new Error(r.problem);
    const img = await loadImage(Buffer.from(r.bytes));
    expect([img.width, img.height]).toEqual([10, 20]);
  });
});

describe("the photo's time as an exact moment", () => {
  const phoneZone = () => {
    throw new Error("not used when the file has an offset");
  };

  it("with the offset in the file", () => {
    expect(photoTimeIso({ local: "2026:12:12 14:03:22", offset: "-05:00" }, phoneZone)).toBe("2026-12-12T19:03:22.000Z");
    expect(photoTimeIso({ local: "2026:07:01 09:00:00", offset: "+05:30" }, phoneZone)).toBe("2026-07-01T03:30:00.000Z");
  });

  it("without one, the phone's own time zone (given by the screen)", () => {
    const easternWinter = (y: number, mo: number, d: number, h: number, mi: number, s: number) => Date.UTC(y, mo - 1, d, h + 5, mi, s);
    expect(photoTimeIso({ local: "2026:12:12 14:03:22", offset: null }, easternWinter)).toBe("2026-12-12T19:03:22.000Z");
  });

  it("a time that can't be read is null, never guessed", () => {
    for (const local of ["", "2026-12-12 14:03:22", "2026:13:12 14:03:22", "0000:00:00 00:00:00"]) {
      expect(photoTimeIso({ local, offset: "-05:00" }, phoneZone), local).toBeNull();
    }
  });
});

// Security audit (2026-12-13): pieces a crafted file could use to carry hidden detail
// past both the phone's cleaning and the server's check.
describe("crafted files can't carry hidden detail", () => {
  const jpegWith = (...extra: Uint8Array[]) => bytes([0xff, 0xd8], ...extra, ...PICTURE, [0xff, 0xd9]);
  const cleanJ = (b: Uint8Array) => {
    const r = cleanPhoto(b);
    if (!r.ok) throw new Error(r.problem);
    return r.bytes;
  };

  it("a rare JPEG marker block (JPG7, reserved) is dropped, and refused by the server", () => {
    for (const m of [0xf7, 0xf0, 0xfd, 0xc8, 0xde, 0xdf]) {
      const f = jpegWith(seg(m, bytes(SECRET)));
      expect(has(cleanJ(f), SECRET)).toBe(false);
      expect(hiddenDetailProblem(f, "image/jpeg")).not.toBeNull();
    }
  });

  it("a fake colour profile (APP2 'ICC_PROFILE' without a real profile) is dropped, and refused by the server", () => {
    const fake = jpegWith(seg(0xe2, bytes("ICC_PROFILE\0", [1, 1], SECRET)));
    expect(has(cleanJ(fake), SECRET)).toBe(false);
    expect(hiddenDetailProblem(fake, "image/jpeg")).toMatch(/hidden details/);
    // A real one split in two parts is kept, and passes.
    const icc = iccProfile();
    const split = jpegWith(seg(0xe2, bytes("ICC_PROFILE\0", [1, 2], icc.subarray(0, 70))), seg(0xe2, bytes("ICC_PROFILE\0", [2, 2], icc.subarray(70))));
    expect(hiddenDetailProblem(split, "image/jpeg")).toBeNull();
    expect(has(cleanJ(split), "acsp")).toBe(true);
    // Text added after a real profile is refused too.
    expect(hiddenDetailProblem(jpegWith(seg(0xe2, bytes("ICC_PROFILE\0", [1, 1], icc, SECRET))), "image/jpeg")).toMatch(/hidden details/);
  });

  it("IPTC (APP13) and a JFIF thumbnail (APP0 JFXX) are dropped, and refused by the server", () => {
    for (const f of [jpegWith(seg(0xed, bytes("Photoshop 3.0\0", SECRET))), jpegWith(seg(0xe0, bytes("JFXX\0", [0x10], SECRET)))]) {
      expect(has(cleanJ(f), SECRET)).toBe(false);
      expect(hiddenDetailProblem(f, "image/jpeg")).toMatch(/hidden details/);
    }
  });

  /** A PNG chunk with its real checksum (the server refuses a wrong one). */
  const chunk = (type: string, data: Uint8Array) => {
    const crc = crc32(bytes(type, data));
    return bytes([0, 0, data.length >> 8, data.length & 0xff], type, data, [crc >>> 24, (crc >>> 16) & 0xff, (crc >>> 8) & 0xff, crc & 0xff]);
  };
  const pngWith = (...extra: Uint8Array[]) => bytes([0x89], "PNG\r\n\x1a\n", chunk("IHDR", bytes(Array(13).fill(0))), ...extra, chunk("IDAT", bytes([7, 7, 7])), chunk("IEND", bytes([])));

  it("a PNG chunk longer than the standard size (text after pHYs, gAMA, sRGB, cHRM, bKGD, sBIT) is dropped, and refused by the server", () => {
    for (const [type, size] of [["pHYs", 9], ["gAMA", 4], ["sRGB", 1], ["cHRM", 32], ["bKGD", 6], ["sBIT", 4]] as const) {
      const f = pngWith(chunk(type, bytes(Array(size).fill(1), SECRET)));
      const r = cleanPhoto(f);
      expect(r.ok && has(r.bytes, SECRET)).toBe(false);
      expect(hiddenDetailProblem(f, "image/png")).toMatch(/hidden details|bad chunk/);
      // The right size is kept and passes.
      const ok = pngWith(chunk(type, bytes(Array(size).fill(1))));
      expect(hiddenDetailProblem(ok, "image/png")).toBeNull();
    }
    // A wrong-size header can't be fixed: refused.
    expect(cleanPhoto(bytes([0x89], "PNG\r\n\x1a\n", chunk("IHDR", bytes(Array(13).fill(0), SECRET)), chunk("IEND", bytes([]))))).toEqual({ ok: false, problem: UNREADABLE });
  });

  it("PNG text, XMP, time and content-credential chunks are dropped, and refused by the server", () => {
    for (const type of ["zTXt", "iTXt", "tIME", "caBX"]) {
      const f = pngWith(chunk(type, bytes(SECRET)));
      const r = cleanPhoto(f);
      expect(r.ok && has(r.bytes, SECRET)).toBe(false);
      expect(hiddenDetailProblem(f, "image/png")).toMatch(/hidden details/);
    }
  });

  it("a colour profile with text after its last tag (size field updated to match) is dropped, and refused by the server", () => {
    const icc = iccProfile();
    const padded = bytes(icc, SECRET);
    padded.set([0, 0, (padded.length >> 8) & 0xff, padded.length & 0xff], 0);
    const f = jpegWith(seg(0xe2, bytes("ICC_PROFILE\0", [1, 1], padded)));
    expect(has(cleanJ(f), SECRET)).toBe(false);
    expect(hiddenDetailProblem(f, "image/jpeg")).toMatch(/hidden details/);
    // A profile whose tag covers the text is a real tag: kept (a tag's own text is the profile's).
    const tagged = new Uint8Array(144 + 8);
    tagged.set(icc.subarray(0, 128));
    tagged.set([0, 0, 0, tagged.length], 0);
    tagged.set([0, 0, 0, 1], 128); // one tag
    tagged.set([0x64, 0x65, 0x73, 0x63, 0, 0, 0, 144, 0, 0, 0, 8], 132); // "desc" at 144, 8 bytes
    expect(hiddenDetailProblem(jpegWith(seg(0xe2, bytes("ICC_PROFILE\0", [1, 1], tagged))), "image/jpeg")).toBeNull();
  });

  it("the Adobe colour flag holds only its standard values; anything else is dropped and refused", () => {
    const real = jpegWith(seg(0xee, bytes("Adobe", [0, 100, 0, 0, 0, 0, 1])));
    expect(hiddenDetailProblem(real, "image/jpeg")).toBeNull();
    const odd = jpegWith(seg(0xee, bytes("Adobe", [0x4c, 0x41, 0x54, 0x33, 0x38, 0x4e, 0x07])));
    expect(has(cleanJ(odd), "LAT38N")).toBe(false);
    expect(hiddenDetailProblem(odd, "image/jpeg")).toMatch(/hidden details/);
  });

  it("PNG: a wrong checksum is refused by the server and rewritten when cleaning; iCCP is dropped", () => {
    const good = pngWith();
    expect(hiddenDetailProblem(good, "image/png")).toBeNull();
    const bad = good.slice();
    bad[8 + 8 + 13 + 3] ^= 0x41; // IHDR's checksum, one byte changed
    expect(hiddenDetailProblem(bad, "image/png")).toMatch(/checksum/);
    const r = cleanPhoto(bad);
    expect(r.ok && hiddenDetailProblem(r.bytes, "image/png")).toBeNull();
    const withIcc = pngWith(chunk("iCCP", bytes("lat 38.9 lon -77.0\0\0", [1, 2, 3])));
    const c = cleanPhoto(withIcc);
    expect(c.ok && has(c.bytes, "lat 38.9")).toBe(false);
    expect(hiddenDetailProblem(withIcc, "image/png")).toMatch(/hidden details/);
  });

  it("the orientation-only Exif must be exactly the one cleaning writes, once; fixed-size blocks have no spare bytes", () => {
    const cleaned = cleanJ(phoneJpeg({ orientation: 6 }));
    expect(hiddenDetailProblem(cleaned, "image/jpeg")).toBeNull();
    const at = Buffer.from(cleaned).indexOf(Buffer.from("Exif"));
    const segment = cleaned.subarray(at - 4, at - 4 + 34);
    // Twice: refused (each copy could carry a few bytes).
    expect(hiddenDetailProblem(bytes([0xff, 0xd8], segment, segment, ...PICTURE, [0xff, 0xd9]), "image/jpeg")).toMatch(/Exif/);
    // A spare byte of the value field changed: refused.
    const tweaked = segment.slice();
    tweaked[tweaked.length - 5] = 0x41;
    expect(hiddenDetailProblem(bytes([0xff, 0xd8], tweaked, ...PICTURE, [0xff, 0xd9]), "image/jpeg")).toMatch(/Exif/);
    // A restart-interval block with extra bytes: refused by both.
    const dri = jpegWith(seg(0xdd, bytes([0, 4], SECRET)));
    expect(hiddenDetailProblem(dri, "image/jpeg")).toMatch(/segment length/);
    expect(cleanPhoto(dri)).toEqual({ ok: false, problem: UNREADABLE });
  });

  it("a colour profile with anything in its reserved header bytes is refused", () => {
    const icc = iccProfile();
    icc.set([0x4c, 0x41, 0x54], 110);
    expect(hiddenDetailProblem(jpegWith(seg(0xe2, bytes("ICC_PROFILE\0", [1, 1], icc))), "image/jpeg")).toMatch(/colour profile/);
  });

  it("AVIF and WebP are refused (only JPEG or PNG)", () => {
    expect(cleanPhoto(bytes([0, 0, 0, 0x1c], "ftypavif", Array(20).fill(0)))).toEqual({ ok: false, problem: "Only photos (JPEG or PNG) can be added." });
    expect(cleanPhoto(bytes("RIFF", [0, 0, 0, 0], "WEBPVP8 ", Array(20).fill(0)))).toEqual({ ok: false, problem: "Only photos (JPEG or PNG) can be added." });
  });
});
