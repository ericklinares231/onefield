import "server-only";
// A visit's field paperwork as one Word file, in the pilot firm's layout: the
// Daily Log (portrait: Time | Notes) then the Data Sheet (landscape: one row
// per sample, COMMENTS, the key), each with the firm name as letterhead, the
// header lines, and "Reviewed by" and "Page x of y" at the foot. Marked as a
// draft until a reviewer or admin signs it; a signed copy prints "Reviewed by"
// with the initials, the signature and the date. Every word comes from buildDailyLog
// and buildDataSheet; the docx library writes text as text, so nothing typed
// can become Word markup.

import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  ImageRun,
  type ISectionOptions,
  Packer,
  PageNumber,
  PageOrientation,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from "docx";
import { type DailyLog, printable } from "./daily-log";
import { DATA_SHEET_COLUMNS, type DataSheet } from "./data-sheet";

const FONT = "Times New Roman";
// Characters XML forbids are removed (a pasted note can carry them; Word would refuse the file).
const run = (text: string, o: { bold?: boolean; size?: number; color?: string } = {}) =>
  new TextRun({ text: printable(text), bold: o.bold, size: o.size ?? 22, color: o.color, font: FONT });
const W = 9360; // 6.5 in of text width
const TIME_W = 1200;

const cell = (paragraphs: Paragraph[], width: number, header = false) =>
  new TableCell({
    width: { size: width, type: WidthType.DXA },
    shading: header ? { type: ShadingType.CLEAR, fill: "D9D9D9", color: "auto" } : undefined,
    margins: { top: 60, bottom: 60, left: 100, right: 100 },
    children: paragraphs,
  });

/** Column widths from the firm's template (landscape, 0.5 in margins). */
const SHEET_W = [1285, 4860, 990, 1140, 900, 810, 1110, 1030, 1040, 990];
const SHEET_TOTAL = SHEET_W.reduce((a, b) => a + b, 0);

const title = (text: string) => new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 240 }, children: [run(text, { bold: true, size: 28 })] });
const headerLines = (lines: DailyLog["header"]) =>
  lines.map(([label, value]) => new Paragraph({ spacing: { after: 60 }, children: [run(`${label}: `, { bold: true }), run(value)] }));

/** A signed copy: who signed, when (in the visit's own words and time), and the signature image. */
export type SignedBy = { name: string; initials: string; signedAtText: string; signaturePng: Uint8Array };

export async function visitPaperworkDocx(log: DailyLog, sheet: DataSheet, firmName: string, signed: SignedBy | null = null): Promise<Buffer> {
  return Packer.toBuffer(new Document({ sections: visitPaperworkSections(log, sheet, firmName, signed) }));
}

/** The daily log (portrait) and data sheet (landscape) as Word sections, also appended to a final report. */
export function visitPaperworkSections(log: DailyLog, sheet: DataSheet, firmName: string, signed: SignedBy | null): ISectionOptions[] {
  const header = new Header({
    children: [
      ...(signed ? [] : [new Paragraph({ alignment: AlignmentType.CENTER, children: [run("Draft: not yet reviewed", { bold: true, size: 18, color: "C00000" })] })]),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: "999999", space: 4 } },
        children: [run(firmName, { bold: true, size: 32 })],
      }),
    ],
  });
  const footer = new Footer({
    children: [
      ...(signed
        ? [
            new Paragraph({
              children: [
                run(`Reviewed by: ${signed.initials}  `),
                new ImageRun({ type: "png", data: signed.signaturePng, transformation: { width: 150, height: 50 } }),
                run(`  ${signed.name}, ${signed.signedAtText}`, { size: 18 }),
              ],
            }),
          ]
        : [new Paragraph({ children: [run("Reviewed by: ______________")] })]),
      new Paragraph({
        alignment: AlignmentType.RIGHT,
        children: [new TextRun({ children: ["Page: ", PageNumber.CURRENT, " of ", PageNumber.TOTAL_PAGES], size: 20, font: FONT })],
      }),
    ],
  });

  const table = new Table({
    width: { size: W, type: WidthType.DXA },
    columnWidths: [TIME_W, W - TIME_W],
    rows: [
      new TableRow({
        tableHeader: true,
        children: [cell([new Paragraph({ children: [run("Time", { bold: true })] })], TIME_W, true), cell([new Paragraph({ children: [run("Notes", { bold: true })] })], W - TIME_W, true)],
      }),
      ...log.rows.map(
        (r) =>
          new TableRow({
            cantSplit: false,
            children: [
              cell([new Paragraph({ children: [run(r.time)] })], TIME_W),
              cell(
                r.lines.map((line) => new Paragraph({ spacing: { after: 60 }, children: [run(line)] })),
                W - TIME_W,
              ),
            ],
          }),
      ),
    ],
  });

  const sheetTable = new Table({
    width: { size: SHEET_TOTAL, type: WidthType.DXA },
    columnWidths: SHEET_W,
    rows: [
      new TableRow({ tableHeader: true, children: DATA_SHEET_COLUMNS.map((c, i) => cell([new Paragraph({ children: [run(c, { bold: true, size: 18 })] })], SHEET_W[i], true)) }),
      ...sheet.rows.map((r) => new TableRow({ children: r.map((v, i) => cell([new Paragraph({ children: [run(v, { size: 18 })] })], SHEET_W[i])) })),
    ],
  });

  return [
    {
      properties: { page: { size: { width: 12240, height: 15840 }, margin: { top: 1440, bottom: 1440, left: 1440, right: 1440 } } },
      headers: { default: header },
      footers: { default: footer },
      children: [title(log.title), ...headerLines(log.header), new Paragraph({ spacing: { after: 120 }, children: [] }), table],
    },
    {
      // Landscape like the firm's sheet (docx takes portrait sizes and turns them).
      properties: { page: { size: { width: 12240, height: 15840, orientation: PageOrientation.LANDSCAPE }, margin: { top: 1080, bottom: 1080, left: 720, right: 720 } } },
      headers: { default: header },
      footers: { default: footer },
      children: [
        title(sheet.title),
        ...headerLines(sheet.header),
        new Paragraph({ spacing: { after: 120 }, children: [] }),
        sheetTable,
        new Paragraph({ spacing: { before: 200, after: 60 }, children: [run("COMMENTS:", { bold: true })] }),
        ...sheet.comments.map((c) => new Paragraph({ spacing: { after: 40 }, children: [run(c, { size: 20 })] })),
        new Paragraph({ spacing: { before: 200, after: 60 }, children: [run("key", { bold: true })] }),
        ...sheet.key.map(([code, label]) => new Paragraph({ spacing: { after: 0 }, children: [run(`${code}`, { bold: true, size: 20 }), run(`    ${label}`, { size: 20 })] })),
      ],
    },
  ];
}
