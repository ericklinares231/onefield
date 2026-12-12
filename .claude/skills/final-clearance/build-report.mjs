// Builds the draft final clearance report (.docx) in the firm's layout:
// letter, Table I, Appendix A (field paperwork), Appendix B (IH certification).
//   node build-report.mjs <report folder>
// Reads <folder>/report.json (the words, written from the firm profile and the
// job facts) and <folder>/calc.json (the output of scripts/clearance-calc.mjs).
// Table I and the sample counts come only from calc.json; this refuses to build
// a letter when calc.json says the clearance doesn't pass. No real names live
// here: they come from report.json, which stays outside the repository.
// Needs the "docx" package in ~/Documents/OneField-reports/.tools.

import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";

const require = createRequire(path.join(os.homedir(), "Documents/OneField-reports/.tools/package.json"));
const {
  AlignmentType, BorderStyle, Document, Footer, Header, ImageRun, Packer, PageBreak, PageNumber,
  Paragraph, ShadingType, Table, TableCell, TableRow, TextRun, WidthType,
} = require("docx");

const folder = process.argv[2];
if (!folder) {
  console.error("Usage: node build-report.mjs <report folder>");
  process.exit(2);
}
const report = JSON.parse(readFileSync(path.join(folder, "report.json"), "utf8"));
const calc = JSON.parse(readFileSync(path.join(folder, "calc.json"), "utf8"));
if (!calc.passes) {
  console.error("calc.json says the clearance doesn't pass (or a stop flag is open): no letter. Write review-notes.md instead.");
  process.exit(1);
}

const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const counted = (n) => `${WORDS[n] ?? String(n)} (${n})`;
const fcRows = calc.rows.filter((r) => r.type === "FC");
const fbRows = calc.rows.filter((r) => r.type === "FB");
// {SAMPLES} and {BLANKS} in the words are filled from calc.json, never typed.
const fill = (t) => t.replaceAll("{SAMPLES}", counted(fcRows.length)).replaceAll("{BLANKS}", counted(fbRows.length));
for (const t of [...report.letter.paragraphs, ...report.letter.sampling]) {
  if (/\[\[MISSING/.test(t)) console.error(`Note: the draft still has a missing fact: ${t.match(/\[\[MISSING[^\]]*\]\]/)[0]}`);
}

const FONT = "Times New Roman";
const p = (text, o = {}) =>
  new Paragraph({ spacing: { after: 160 }, alignment: o.align, children: [new TextRun({ text, bold: o.bold, size: o.size ?? 24, font: FONT })] });
const lines = (arr) => arr.map((t) => new Paragraph({ spacing: { after: 0 }, children: [new TextRun({ text: t, size: 24, font: FONT })] }));
const W = 9360; // 6.5 in of text width
const cell = (text, width, header = false) =>
  new TableCell({
    width: { size: width, type: WidthType.DXA },
    shading: header ? { type: ShadingType.CLEAR, fill: "D9D9D9", color: "auto" } : undefined,
    margins: { top: 60, bottom: 60, left: 100, right: 100 },
    children: [new Paragraph({ children: [new TextRun({ text, bold: header, size: 22, font: FONT })] })],
  });
const table = (widths, head, body) =>
  new Table({
    width: { size: W, type: WidthType.DXA },
    columnWidths: widths,
    rows: [new TableRow({ tableHeader: true, children: head.map((h, i) => cell(h, widths[i], true)) }), ...body.map((r) => new TableRow({ children: r.map((c, i) => cell(c, widths[i])) }))],
  });
const pageBreak = () => new Paragraph({ children: [new PageBreak()] });
const heading = (text) => p(text, { bold: true, align: AlignmentType.CENTER, size: 28 });

const header = new Header({
  children: [
    new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "DRAFT for reviewer: not signed, not for the client", bold: true, color: "C00000", size: 20, font: FONT })] }),
    new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: `${report.title}`, size: 20, font: FONT })] }),
    new Paragraph({
      alignment: AlignmentType.RIGHT,
      border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: "999999", space: 4 } },
      children: [new TextRun({ text: report.siteAddress, size: 20, font: FONT })],
    }),
  ],
});
const footer = new Footer({
  children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: ["Page ", PageNumber.CURRENT, " of ", PageNumber.TOTAL_PAGES], size: 20, font: FONT })] })],
});

const L = report.letter;
const letter = [
  p(report.firm.name, { bold: true, size: 32 }),
  p(report.firm.contact, { size: 20 }),
  p(L.date),
  ...lines(L.to),
  p(""),
  p(`Re: ${L.re}`, { bold: true }),
  p(L.greeting),
  ...L.paragraphs.map((t) => p(fill(t))),
  table([4680, 4680], ["Location", "Material"], report.scope.map((s) => [s.location, s.material])),
  p(""),
  p("Final Clearance Air Sampling", { bold: true }),
  ...L.sampling.map((t) => p(fill(t))),
  p("Sincerely,"),
  p(report.firm.name),
  p(""),
  p("______________________________ (reviewer signs here)"),
  ...lines([report.reviewer.name, ...report.reviewer.titles, report.firm.contact]),
];

const tableI = [
  pageBreak(),
  heading("TABLE I"),
  heading("PCM Air Sampling Results"),
  p(`PCM Final Clearance · ${report.siteAddress} · ${L.date}`, { align: AlignmentType.CENTER }),
  table(
    [1700, 1800, 3860, 2000],
    ["Sample Number", "Type", "Location", "Results (f/cc)"],
    calc.rows.map((r) => [
      r.id,
      r.type === "FC" ? "Final/Inside" : "Field Blank",
      r.location,
      r.result,
    ]),
  ),
];

const appendixA = [pageBreak(), heading("APPENDIX A"), heading("FIELD PAPERWORK")];
for (const img of report.fieldPaperworkImages ?? []) {
  const type = img.toLowerCase().endsWith(".png") ? "png" : "jpg";
  appendixA.push(new Paragraph({ children: [new ImageRun({ type, data: readFileSync(img), transformation: { width: 620, height: 800 } })] }));
}
if (!(report.fieldPaperworkImages ?? []).length) appendixA.push(p("The IH's daily log and data sheet are attached separately.", { align: AlignmentType.CENTER }));

const appendixB = [pageBreak(), heading("APPENDIX B"), heading("INDUSTRIAL HYGIENIST CERTIFICATION"), p("Attached separately.", { align: AlignmentType.CENTER })];

const doc = new Document({
  sections: [
    {
      properties: { page: { size: { width: 12240, height: 15840 }, margin: { top: 1440, bottom: 1440, left: 1440, right: 1440 } } },
      headers: { default: header },
      footers: { default: footer },
      children: [...letter, ...tableI, ...appendixA, ...appendixB],
    },
  ],
});
const out = path.join(folder, `${report.siteAddress} PCM Final Clearance DRAFT.docx`);
writeFileSync(out, await Packer.toBuffer(doc));
console.log(out);
