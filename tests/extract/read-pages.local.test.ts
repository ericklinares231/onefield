// Reads the real Test job G survey end to end (PDF text + rules). The survey
// is a client record, so it never goes in the repository: this test only runs
// when TEST_JOB_G_PDF points at the copy in the owner's pilot files, e.g.
//   TEST_JOB_G_PDF="$HOME/Documents/OneField-pilot-files/G-.../<survey>.pdf" npm test
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { findMaterials } from "@/lib/extract/materials";
import { readPdfPages } from "@/lib/extract/read-pages";

const file = process.env.TEST_JOB_G_PDF;

describe.skipIf(!file)("reading the real Test job G survey", () => {
  it("reads all 30 pages (the body as text) and finds 16 asbestos-containing samples and 2 trace samples", { timeout: 180_000 }, async () => {
    const pages = await readPdfPages(new Uint8Array(readFileSync(file as string)));
    expect(pages).toHaveLength(30);
    // The report body is real text; plan and photo pages may be scanned as images.
    expect(pages.slice(0, 7).every((p) => p.method === "text")).toBe(true);
    const rows = findMaterials(pages);
    expect(rows.filter((r) => !/^Trace/.test(r.asbestosContent ?? ""))).toHaveLength(16);
    expect(rows.filter((r) => /^Trace/.test(r.asbestosContent ?? ""))).toHaveLength(2);
  });
});
