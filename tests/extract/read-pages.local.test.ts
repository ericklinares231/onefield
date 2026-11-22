// Reads the real Test job A inspection report end to end (scan + rules).
// The report is a client record, so it never goes in the repository: this
// test only runs when TEST_JOB_A_PDF points at a copy outside it, e.g.
//   TEST_JOB_A_PDF=/path/to/report.pdf npm test
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { findMaterials } from "@/lib/extract/materials";
import { readPdfPages } from "@/lib/extract/read-pages";

const file = process.env.TEST_JOB_A_PDF;

describe.skipIf(!file)("reading the real Test job A report", () => {
  it("scans all 4 pages and finds the 19 materials", { timeout: 180_000 }, async () => {
    const pages = await readPdfPages(new Uint8Array(readFileSync(file as string)));
    expect(pages.map((p) => p.method)).toEqual(["ocr", "ocr", "ocr", "ocr"]);
    expect(new Set(findMaterials(pages).map((r) => r.material)).size).toBe(19);
  });
});
