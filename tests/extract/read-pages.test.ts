// A small invented report made on a computer (real text, not a scan).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { totalsByMaterial } from "@/lib/calc/material-totals";
import { findJobFields } from "@/lib/extract/job-fields";
import { findMaterials } from "@/lib/extract/materials";
import { DocumentReadError, readPdfPages } from "@/lib/extract/read-pages";

const sample = () =>
  new Uint8Array(readFileSync(new URL("../fixtures/sample-text-report.pdf", import.meta.url)));

describe("readPdfPages", () => {
  it("uses the PDF's own text when it has some (no scanning needed)", async () => {
    const pages = await readPdfPages(sample());
    expect(pages).toHaveLength(1);
    expect(pages[0].method).toBe("text");

    expect(findJobFields(pages).address?.value).toBe("5 Sample Pl., Laurel, MD 20707");

    const rows = findMaterials(pages);
    expect(rows.find((r) => r.material === "Pipe Wrap - White")).toMatchObject({
      quantity: 85,
      unit: "LF",
      category: "friable",
      condition: "poor",
      workArea: "1st floor",
    });
    expect(totalsByMaterial(rows).find((t) => t.material === "Floor Tile - Green")?.total).toBe(1550);
  });

  it("refuses a file that isn't a PDF", async () => {
    const notPdf = new TextEncoder().encode("just some text, not a PDF");
    await expect(readPdfPages(notPdf)).rejects.toBeInstanceOf(DocumentReadError);
  });
});
