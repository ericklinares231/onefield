import "server-only";
// A signed final report as a PDF, the same content as the Word file
// (final-report-docx.ts): the letter in the firm's layout with the signer's
// signature, Table I, then Appendix A with every signed daily log and data
// sheet (the daily log's own PDF pages) and the visits left out. Each appended
// log starts with its own "Reviewed by" line and signature. Every word comes
// from the signed copy; pdfmake writes text as text and never fetches anything.
// A character the font can't print stops the PDF (the Word file still works).

import pdfmake from "pdfmake";
import { printable } from "./daily-log";
import { type SignedBy } from "./daily-log-docx";
import { paperworkContent, paperworkText, unprintable, UnprintableError } from "./daily-log-pdf";
import type { FinalSigner } from "./final-report-docx";
import type { SignedFinalReport } from "./final-report-signed";

const t = (text: string) => printable(text);
const png = (data: Uint8Array) => `data:image/png;base64,${Buffer.from(data).toString("base64")}`;

export async function finalReportPdf(report: SignedFinalReport, signer: FinalSigner, logSigners: Map<string, SignedBy>): Promise<Buffer> {
  const words = [
    report.title,
    report.address,
    report.firmName,
    signer.name,
    ...signer.titles,
    ...report.blocks.flatMap((b) =>
      b.kind === "section" ? [b.heading, ...b.sentences.map((s) => s.text)] : b.kind === "table" ? [...b.columns, ...b.rows.flat()] : b.kind === "lines" ? b.lines : "text" in b ? [b.text] : b.kind === "letterhead" ? [b.firmName, b.contactLine] : [],
    ),
    ...report.leftOut.flatMap((v) => [v.when, v.who, v.reason, v.by]),
    ...report.visits.flatMap((v) => [paperworkText(v.content.log, v.content.sheet), logSigners.get(v.signoffId)?.name ?? ""]),
  ].join("");
  const missing = unprintable(words);
  if (missing.length) throw new UnprintableError(missing);

  const grey = { fillColor: "#D9D9D9" };
  const body: (object | string)[] = [];
  for (const b of report.blocks) {
    if (b.kind === "letterhead") body.push({ text: t(b.firmName), bold: true, fontSize: 16 }, { text: t(b.contactLine), fontSize: 9, margin: [0, 0, 0, 14] });
    else if (b.kind === "lines") body.push({ stack: b.lines.map((l) => t(l)), margin: [0, 0, 0, 10] });
    else if (b.kind === "heading") body.push({ text: t(b.text), bold: true, margin: [0, 6, 0, 6] });
    else if (b.kind === "para") body.push({ text: t(b.text), margin: [0, 0, 0, 10] });
    else if (b.kind === "section" && b.sentences.length) body.push({ text: t(b.heading), bold: true, margin: [0, 6, 0, 6] }, { text: t(b.sentences.map((s) => s.text).join(" ")), margin: [0, 0, 0, 10] });
    else if (b.kind === "table")
      body.push({
        margin: [0, 0, 0, 12],
        table: { headerRows: 1, widths: b.columns.map((_, i) => (b.columns.length === 5 && i === 3 ? "*" : b.columns.length === 2 ? "*" : "auto")), body: [b.columns.map((c) => ({ text: t(c), bold: true, ...grey })), ...b.rows.map((r) => r.map((c) => t(c)))] },
      });
    else if (b.kind === "pagebreak") body.push({ text: "", pageBreak: "before" });
    else if (b.kind === "signature")
      body.push(
        { text: "Sincerely,", margin: [0, 6, 0, 6] },
        t(report.firmName),
        { image: png(signer.signaturePng), fit: [180, 60], margin: [0, 6, 0, 2] },
        t(signer.name),
        ...signer.titles.map((x) => t(x)),
        { text: t(signer.signedAtText), fontSize: 8, margin: [0, 2, 0, 10] },
      );
  }

  const appendix: (object | string)[] = [
    { text: "APPENDIX A", bold: true, fontSize: 14, alignment: "center", pageBreak: "before" },
    { text: "DAILY LOGS AND DATA SHEETS", bold: true, fontSize: 14, alignment: "center", margin: [0, 0, 0, 12] },
    { text: `The signed daily log and data sheet of each visit follow, in date order (${report.visits.length}).`, alignment: "center", margin: [0, 0, 0, 12] },
    ...(report.leftOut.length ? [{ text: "Visits not part of this report:", bold: true, margin: [0, 0, 0, 4] }, ...report.leftOut.map((v) => t(`${v.when} (${v.who}): ${v.reason} (decided by ${v.by})`))] : []),
  ];
  for (const v of report.visits) {
    const s = logSigners.get(v.signoffId);
    appendix.push(
      { text: "", pageBreak: "before", pageOrientation: "portrait" },
      s
        ? { columns: [{ width: "auto", text: `Reviewed by: ${t(s.initials)}`, margin: [0, 14, 6, 0] }, { width: 120, image: png(s.signaturePng), fit: [120, 40] }, { width: "*", text: `${t(s.name)}, ${t(s.signedAtText)}`, fontSize: 8, margin: [6, 16, 0, 0] }], margin: [0, 0, 0, 10] }
        : { text: "Reviewed by: ______________", margin: [0, 0, 0, 10] },
      ...paperworkContent(v.content.log, v.content.sheet),
    );
  }

  const doc = {
    info: { title: t(`${report.title} ${report.address}`), producer: "OneField", creator: "OneField" },
    pageSize: "LETTER",
    pageMargins: [54, 64, 54, 56],
    defaultStyle: { font: "Roboto", fontSize: 10 },
    header: (_page: number, _pages: number, size: { width: number }) => ({
      margin: [54, 22, 54, 0],
      stack: [
        { text: t(report.title), fontSize: 9, alignment: "right" },
        { text: t(report.address), fontSize: 9, alignment: "right" },
        { canvas: [{ type: "line", x1: 0, y1: 4, x2: size.width - 108, y2: 4, lineWidth: 0.5, lineColor: "#999999" }] },
      ],
    }),
    footer: (page: number, pages: number) => ({ text: `Page ${page} of ${pages}`, fontSize: 9, alignment: "center", margin: [0, 16, 0, 0] }),
    content: [...body, ...appendix],
  };
  return pdfmake.createPdf(doc).getBuffer();
}
