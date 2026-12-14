import "server-only";
// A visit's field paperwork as one PDF, the same pages as the Word file
// (daily-log-docx.ts): the Daily Log (portrait: Time | Notes), then the Data
// Sheet (landscape), with the firm name as letterhead, "Reviewed by" and
// "Page x of y" at the foot, and "Draft: not yet reviewed" until a reviewer or
// admin signs it. Every word comes from buildDailyLog and buildDataSheet;
// pdfmake writes text as text. It never fetches anything: no web addresses and
// no files other than the font, which is loaded once from the pdfmake package.
// A character the font can't print stops the PDF (never a blank or a wrong
// letter on a signed record): the Word file still works.

import { readFileSync } from "node:fs";
import path from "node:path";
import * as fontkit from "fontkit";
import pdfmake from "pdfmake";
import { type DailyLog, printable } from "./daily-log";
import { DATA_SHEET_COLUMNS, type DataSheet } from "./data-sheet";
import type { SignedBy } from "./daily-log-docx";

const FONT_FILES = { normal: "Roboto-Regular.ttf", bold: "Roboto-Medium.ttf", italics: "Roboto-Italic.ttf", bolditalics: "Roboto-MediumItalic.ttf" };
let fonts: { regular: ReturnType<typeof fontkit.create>; bold: ReturnType<typeof fontkit.create> } | null = null;

function setUp() {
  if (fonts) return fonts;
  const dir = path.join(process.cwd(), "node_modules/pdfmake/fonts/Roboto");
  const data = Object.fromEntries(Object.values(FONT_FILES).map((f) => [f, readFileSync(path.join(dir, f))]));
  for (const [name, buf] of Object.entries(data)) pdfmake.sharedVirtualfs.writeFileSync(name, buf);
  pdfmake.setUrlAccessPolicy(() => false);
  pdfmake.setLocalAccessPolicy(() => false);
  pdfmake.setFonts({ Roboto: FONT_FILES });
  fonts = { regular: fontkit.create(data[FONT_FILES.normal]), bold: fontkit.create(data[FONT_FILES.bold]) };
  return fonts;
}

/** Characters in the paperwork the PDF font can't print (empty: the PDF can be made). */
export function unprintableInPdf(log: DailyLog, sheet: DataSheet, firmName: string, signerName = ""): string[] {
  return unprintable(paperworkText(log, sheet) + firmName + signerName);
}

/** Every word of a daily log and data sheet, for the font check. */
export const paperworkText = (log: DailyLog, sheet: DataSheet) =>
  [log.title, ...log.header.flat(), ...log.rows.flatMap((r) => [r.time, ...r.lines]), sheet.title, ...sheet.header.flat(), ...sheet.rows.flat(), ...sheet.comments, ...sheet.key.flat()].join("");

/** Characters the PDF font can't print (empty: the PDF can be made). Also sets up pdfmake once. */
export function unprintable(text: string): string[] {
  const f = setUp();
  const missing = new Set<string>();
  for (const ch of printable(text)) {
    const cp = ch.codePointAt(0)!;
    if (/\s/.test(ch)) continue;
    if (!f.regular.hasGlyphForCodePoint(cp) || !f.bold.hasGlyphForCodePoint(cp)) missing.add(ch);
  }
  return [...missing];
}

const LANDSCAPE_W = 792 - 2 * 54;
/** Column shares from the firm's template (same as the Word file). */
const SHEET_SHARES = [1285, 4860, 990, 1140, 900, 810, 1110, 1030, 1040, 990];
const SHEET_TOTAL = SHEET_SHARES.reduce((a, b) => a + b, 0);
const t = (text: string) => printable(text);

export async function visitPaperworkPdf(log: DailyLog, sheet: DataSheet, firmName: string, signed: SignedBy | null = null): Promise<Buffer> {
  const missing = unprintableInPdf(log, sheet, firmName, signed?.name);
  if (missing.length) throw new UnprintableError(missing);

  const doc = {
    info: { title: t(log.title), producer: "OneField", creator: "OneField" },
    pageSize: "LETTER",
    pageMargins: [54, signed ? 64 : 76, 54, signed ? 84 : 56],
    defaultStyle: { font: "Roboto", fontSize: 10 },
    header: (_page: number, _pages: number, size: { width: number }) => ({
      margin: [54, 22, 54, 0],
      stack: [
        ...(signed ? [] : [{ text: "Draft: not yet reviewed", bold: true, fontSize: 9, color: "#C00000", alignment: "center" }]),
        { text: t(firmName), bold: true, fontSize: 16, alignment: "center" },
        { canvas: [{ type: "line", x1: 0, y1: 4, x2: size.width - 108, y2: 4, lineWidth: 0.5, lineColor: "#999999" }] },
      ],
    }),
    footer: (page: number, pages: number) => ({
      margin: [54, 6, 54, 0],
      columns: [
        signed
          ? {
              width: "*",
              columns: [
                { width: "auto", text: `Reviewed by: ${t(signed.initials)}`, margin: [0, 18, 6, 0] },
                { width: 120, image: `data:image/png;base64,${Buffer.from(signed.signaturePng).toString("base64")}`, fit: [120, 40] },
                { width: "*", text: `${t(signed.name)}, ${t(signed.signedAtText)}`, fontSize: 8, margin: [6, 20, 0, 0] },
              ],
            }
          : { width: "*", text: "Reviewed by: ______________" },
        { width: "auto", text: `Page: ${page} of ${pages}`, fontSize: 9, alignment: "right", margin: [0, signed ? 20 : 0, 0, 0] },
      ],
    }),
    content: [
      ...paperworkContent(log, sheet),
    ],
  };
  return pdfmake.createPdf(doc).getBuffer();
}

/** The daily log (portrait) then the data sheet (landscape), as pdfmake content; also appended to a final report. */
export function paperworkContent(log: DailyLog, sheet: DataSheet): object[] {
  const headerLines = (lines: DailyLog["header"]) => lines.map(([label, value]) => ({ text: [{ text: `${t(label)}: `, bold: true }, t(value)], margin: [0, 0, 0, 3] }));
  const title = (text: string) => ({ text: t(text), bold: true, fontSize: 14, alignment: "center", margin: [0, 0, 0, 12] });
  const grey = { fillColor: "#D9D9D9" };
  return [
  title(log.title),
  ...headerLines(log.header),
  {
    margin: [0, 8, 0, 0],
    table: {
      headerRows: 1,
      widths: [52, "*"],
      body: [
        [{ text: "Time", bold: true, ...grey }, { text: "Notes", bold: true, ...grey }],
        ...log.rows.map((r) => [t(r.time), { stack: r.lines.map((line) => ({ text: t(line), margin: [0, 0, 0, 3] })) }]),
      ],
    },
  },
  { text: "", pageBreak: "before", pageOrientation: "landscape" },
  title(sheet.title),
  ...headerLines(sheet.header),
  {
    margin: [0, 8, 0, 0],
    fontSize: 8,
    table: {
      headerRows: 1,
      // Each cell adds 8 pt of padding and a 1 pt border to its width.
      widths: SHEET_SHARES.map((w) => Math.floor((w / SHEET_TOTAL) * (LANDSCAPE_W - 9 * SHEET_SHARES.length - 1))),
      body: [DATA_SHEET_COLUMNS.map((c) => ({ text: t(c), bold: true, ...grey })), ...sheet.rows.map((r) => r.map((v) => t(v)))],
    },
  },
  { text: "COMMENTS:", bold: true, margin: [0, 12, 0, 3] },
  ...sheet.comments.map((c) => ({ text: t(c), fontSize: 9, margin: [0, 0, 0, 2] })),
  { text: "key", bold: true, margin: [0, 12, 0, 3] },
  ...sheet.key.map(([code, label]) => ({ text: [{ text: t(code), bold: true }, `    ${t(label)}`], fontSize: 9 })),
  ];
}

export class UnprintableError extends Error {
  constructor(readonly characters: string[]) {
    super(`The PDF can't print these characters: ${characters.join(" ")}. Download the Word file instead, or ask the tech to retype the note.`);
  }
}
