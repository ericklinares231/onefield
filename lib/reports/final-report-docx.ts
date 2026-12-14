import "server-only";
// A signed final report as a Word file in the firm's layout (Test job F's
// "Asbestos Final Report"): letterhead, date, recipient, Re: line, the firm's
// paragraphs, the scope table, the description, air sampling and the clearance
// result, "Sincerely," with the signer's signature, name and titles; Table I on
// its own page; then Appendix A: every signed daily log and data sheet in date
// order, each with its own "Reviewed by", and any visit left out of the report
// with its reason. Every word comes from the signed copy; docx writes text as text.

import { AlignmentType, BorderStyle, Document, Footer, Header, ImageRun, type ISectionOptions, Packer, PageBreak, PageNumber, Paragraph, ShadingType, Table, TableCell, TableRow, TextRun, WidthType } from "docx";
import { printable } from "./daily-log";
import { type SignedBy, visitPaperworkSections } from "./daily-log-docx";
import type { SignedFinalReport } from "./final-report-signed";

export type FinalSigner = { name: string; titles: string[]; signedAtText: string; signaturePng: Uint8Array };

const FONT = "Times New Roman";
const W = 9360; // 6.5 in of text width
const run = (text: string, o: { bold?: boolean; size?: number } = {}) => new TextRun({ text: printable(text), bold: o.bold, size: o.size ?? 24, font: FONT });
const para = (text: string, o: { bold?: boolean; size?: number; align?: (typeof AlignmentType)[keyof typeof AlignmentType]; after?: number } = {}) =>
  new Paragraph({ alignment: o.align, spacing: { after: o.after ?? 200 }, children: [run(text, o)] });
const cell = (text: string, width: number, header: boolean) =>
  new TableCell({
    width: { size: width, type: WidthType.DXA },
    shading: header ? { type: ShadingType.CLEAR, fill: "D9D9D9", color: "auto" } : undefined,
    margins: { top: 60, bottom: 60, left: 100, right: 100 },
    children: [new Paragraph({ children: [run(text, { bold: header, size: 22 })] })],
  });
function table(columns: string[], rows: string[][]) {
  // Wider first columns for Location/Material; Table I's Location gets the most room.
  const shares = columns.length === 2 ? [1, 1] : columns.length === 5 ? [1.3, 1.5, 0.7, 2.6, 1.2] : columns.map(() => 1);
  const total = shares.reduce((a, b) => a + b, 0);
  const widths = shares.map((s) => Math.floor((W * s) / total));
  widths[widths.length - 1] += W - widths.reduce((a, b) => a + b, 0);
  return new Table({
    width: { size: W, type: WidthType.DXA },
    columnWidths: widths,
    rows: [new TableRow({ tableHeader: true, children: columns.map((c, i) => cell(c, widths[i], true)) }), ...rows.map((r) => new TableRow({ children: r.map((c, i) => cell(c, widths[i], false)) }))],
  });
}

export async function finalReportDocx(report: SignedFinalReport, signer: FinalSigner, logSigners: Map<string, SignedBy>): Promise<Buffer> {
  const header = new Header({
    children: [
      new Paragraph({ alignment: AlignmentType.RIGHT, children: [run(report.title, { size: 20 })] }),
      new Paragraph({ alignment: AlignmentType.RIGHT, border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: "999999", space: 4 } }, children: [run(report.address, { size: 20 })] }),
    ],
  });
  const footer = new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: ["Page ", PageNumber.CURRENT, " of ", PageNumber.TOTAL_PAGES], size: 20, font: FONT })] })] });

  const body: (Paragraph | Table)[] = [];
  for (const b of report.blocks) {
    if (b.kind === "letterhead") body.push(para(b.firmName, { bold: true, size: 32, after: 0 }), para(b.contactLine, { size: 20 }));
    else if (b.kind === "lines") body.push(...b.lines.map((l, i) => para(l, { after: i === b.lines.length - 1 ? 200 : 0 })));
    else if (b.kind === "heading") body.push(para(b.text, { bold: true }));
    else if (b.kind === "para") body.push(para(b.text));
    else if (b.kind === "table") body.push(table(b.columns, b.rows), para(""));
    else if (b.kind === "section" && b.sentences.length) body.push(para(b.heading, { bold: true }), para(b.sentences.map((s) => s.text).join(" ")));
    else if (b.kind === "pagebreak") body.push(new Paragraph({ children: [new PageBreak()] }));
    else if (b.kind === "signature")
      body.push(
        para("Sincerely,"),
        para(report.firmName, { after: 60 }),
        new Paragraph({ children: [new ImageRun({ type: "png", data: signer.signaturePng, transformation: { width: 180, height: 60 } })] }),
        para(signer.name, { after: 0 }),
        ...signer.titles.map((t) => para(t, { after: 0 })),
        para(signer.signedAtText, { size: 18 }),
      );
  }

  const appendix: (Paragraph | Table)[] = [new Paragraph({ children: [new PageBreak()] }), para("APPENDIX A", { bold: true, align: AlignmentType.CENTER, size: 28, after: 0 }), para("DAILY LOGS AND DATA SHEETS", { bold: true, align: AlignmentType.CENTER, size: 28 })];
  appendix.push(para(`The signed daily log and data sheet of each visit follow, in date order (${report.visits.length}).`, { align: AlignmentType.CENTER }));
  if (report.leftOut.length) {
    appendix.push(para("Visits not part of this report:", { bold: true }));
    for (const v of report.leftOut) appendix.push(para(`${v.when} (${v.who}): ${v.reason} (decided by ${v.by})`, { after: 60 }));
  }

  const page = { size: { width: 12240, height: 15840 }, margin: { top: 1440, bottom: 1440, left: 1440, right: 1440 } };
  const sections: ISectionOptions[] = [
    { properties: { page }, headers: { default: header }, footers: { default: footer }, children: [...body, ...appendix] },
    ...report.visits.flatMap((v) => visitPaperworkSections(v.content.log, v.content.sheet, report.firmName, logSigners.get(v.signoffId) ?? null)),
  ];
  return Packer.toBuffer(new Document({ sections }));
}
