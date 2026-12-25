import { describe, expect, it } from "vitest";
import { buildDailyLog } from "@/lib/reports/daily-log";
import { buildDataSheet } from "@/lib/reports/data-sheet";
import { UnprintableError, visitPaperworkPdf } from "@/lib/reports/daily-log-pdf";
import { input } from "./daily-log-fixture";

const log = buildDailyLog(input);
const sheet = buildDataSheet({ header: log.header, samples: input.samples, counts: new Map([["s1", { fibers: 0, fields: 100 }]]), sampleTypes: [{ code: "FB", label: "Field Blank" }] });

/** Each page's text and size, read back from the PDF. */
async function readPdf(file: Buffer) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjs.getDocument({ data: new Uint8Array(file), verbosity: 0 }).promise;
  const pages = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const text = (await page.getTextContent()).items.map((x) => ("str" in x ? x.str : "")).join(" ").replace(/\s+/g, " ");
    const [, , w, h] = page.view;
    pages.push({ text, landscape: w > h, images: (await page.getOperatorList()).fnArray.filter((f) => f === pdfjs.OPS.paintImageXObject).length });
  }
  return pages;
}

describe("the PDF", () => {
  it("the same pages as the Word file: daily log (portrait), then the data sheet (landscape), marked draft", async () => {
    const pages = await readPdf(await visitPaperworkPdf(log, sheet, "Firm A (test)"));
    const all = pages.map((p) => p.text).join(" ");
    expect(pages[0].landscape).toBe(false);
    expect(pages.at(-1)!.landscape).toBe(true);
    for (const p of pages) {
      expect(p.text).toContain("Draft: not yet reviewed");
      expect(p.text).toContain("Firm A (test)");
      expect(p.text).toContain("Reviewed by: ______________");
      expect(p.text).toMatch(/Page: \d of \d/);
    }
    expect(all).toContain("Asbestos Monitoring Project Daily Log");
    expect(all).toContain("Thursday October 29, 2026");
    for (const r of log.rows) for (const line of r.lines) expect(all.replace(/\s/g, "")).toContain(line.replace(/\s/g, ""));
    for (const row of sheet.rows) for (const v of row) expect(all.replace(/\s/g, "")).toContain(v.replace(/\s/g, ""));
    expect(all).toContain("NFO");
    expect(all).toContain("COMMENTS:");
  });

  it("signed: no draft mark; Reviewed by with the initials, the signature image and the date", async () => {
    const { createCanvas } = await import("@napi-rs/canvas");
    const png = new Uint8Array(createCanvas(300, 100).toBuffer("image/png"));
    const pages = await readPdf(await visitPaperworkPdf(log, sheet, "Firm A (test)", { name: "Test Reviewer", initials: "TR", signedAtText: "signed Oct 29, 2026 20:05", signaturePng: png }));
    for (const p of pages) {
      expect(p.text).not.toContain("Draft");
      expect(p.text).toContain("Reviewed by: TR");
      expect(p.text).toContain("Test Reviewer, signed Oct 29, 2026 20:05");
      expect(p.images).toBeGreaterThan(0);
    }
  });

  it("typed text stays text; accents print", async () => {
    const tricky = buildDailyLog({ ...input, lines: [{ ...input.lines[0], body: "Bags <b>sealed</b> & labeled; Ødegaard’s crew, José, Łódź" }] });
    const all = (await readPdf(await visitPaperworkPdf(tricky, sheet, "Firm A (test)"))).map((p) => p.text).join(" ");
    expect(all).toContain("Bags <b>sealed</b> & labeled; Ødegaard’s crew, José, Łódź");
  });

  it("a character the font can't print stops the PDF (never a blank on a record)", async () => {
    const odd = buildDailyLog({ ...input, lines: [{ ...input.lines[0], body: "Spoke with 李 about the schedule" }] });
    await expect(visitPaperworkPdf(odd, sheet, "Firm A (test)")).rejects.toBeInstanceOf(UnprintableError);
    await expect(visitPaperworkPdf(odd, sheet, "Firm A (test)")).rejects.toThrow("李");
  });
});

describe("the app's own words always print (dry run 2026-12-25)", () => {
  it("a data sheet with a flow drift over 5% still makes a PDF (the comment says 'to', not an arrow)", async () => {
    const drifting = input.samples.map((s, i) => (i === input.samples.length - 1 && s.flowPostLpm !== null ? { ...s, flowPostLpm: s.flowPostLpm * 1.08 } : s));
    const sheet2 = buildDataSheet({ header: log.header, samples: drifting, counts: new Map(), sampleTypes: [{ code: "FB", label: "Field Blank" }] });
    expect(sheet2.comments.join(" ")).toMatch(/Flow changed \d+% \([0-9.]+ to [0-9.]+ LPM\)/);
    expect(sheet2.comments.join(" ")).not.toContain("→");
    await expect(visitPaperworkPdf(log, sheet2, "Firm A (test)")).resolves.toBeInstanceOf(Buffer);
  });
});
