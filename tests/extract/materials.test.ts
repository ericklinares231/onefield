// Required cases from the Test job A inspection report (scanned, 4 pages).
// The fixture is the scanned text of that report with the address, people and
// company names replaced; the materials, percentages and quantities are real.
import { describe, expect, it } from "vitest";
import { totalsByMaterial } from "@/lib/calc/material-totals";
import { findMaterials } from "@/lib/extract/materials";
import type { PageText } from "@/lib/extract/text";
import scanned from "../fixtures/test-job-a-inspection-ocr.json";

const pages: PageText[] = (scanned as string[]).map((text, i) => ({ page: i + 1, text, method: "ocr" }));
const rows = findMaterials(pages);
const rowsFor = (name: string) => rows.filter((r) => r.material === name);
const totalFor = (name: string) => totalsByMaterial(rows).find((t) => t.material === name);

describe("material list from the Test job A inspection report", () => {
  it("finds all 19 materials", () => {
    const names = new Set(rows.map((r) => r.material));
    expect(names.size).toBe(19);
  });

  it("duct mastic: 350 + 252 + 315 = 917 LF, one row per floor", () => {
    const duct = rowsFor("Duct Wrap Mastic - White");
    expect(duct.map((r) => r.quantity)).toEqual([350, 252, 315]);
    expect(duct.map((r) => r.workArea)).toEqual(["1st floor", "3rd floor", "4th floor"]);
    expect(totalFor("Duct Wrap Mastic - White")).toMatchObject({ total: 917, unit: "LF" });
  });

  it("floor mastic: 152 + 280 + 180 + 650 + 820 + 268 = 2,350 SF", () => {
    expect(rowsFor("Floor Mastic - Black").map((r) => r.quantity)).toEqual([152, 280, 180, 650, 820, 268]);
    expect(totalFor("Floor Mastic - Black")).toMatchObject({ total: 2350, unit: "SF" });
    // Suites 410 and 470: the report says floor mastic below carpet, not floor tile.
    expect(rowsFor("Floor Mastic - Black").map((r) => r.locations)).toContain("below carpet in Suite 470");
  });

  it("VFT white / beige: 1,380 SF", () => {
    expect(totalFor('12" x 12" VFT - White / Beige with Black Mastic')).toMatchObject({
      total: 1380,
      unit: "SF",
    });
  });

  it("a material that continues onto the next page is still read whole", () => {
    const gray = rowsFor('12" x 12" VFT - White / Gray with Black Mastic');
    expect(gray).toHaveLength(1);
    expect(gray[0]).toMatchObject({ quantity: 30, unit: "SF", category: "category_1", sourcePage: 2 });
  });

  it("copies totals as printed and skips rates ('4 linear feet per window')", () => {
    expect(rowsFor("Caulk - White").map((r) => [r.quantity, r.unit])).toEqual([[720, "LF"]]);
  });

  it("uses a count only when no area or length is given", () => {
    expect(rowsFor("Nail Hanger Mastic - Brown").map((r) => [r.quantity, r.unit])).toEqual([[1360, "each"]]);
    expect(rowsFor("Door Caulk - White").map((r) => [r.quantity, r.unit])).toEqual([[207, "LF"]]);
  });

  it("reads category, content and condition", () => {
    expect(rowsFor("Stucco - White")[0]).toMatchObject({ category: "friable", asbestosContent: "2% chrysotile" });
    expect(rowsFor("Drywall Joint Compound")[0].category).toBe("category_2");
    expect(rowsFor("Pipe Mastic - Off-white")[0].condition).toBe("fair to good");
  });

  it("assumed materials have no quantity and say so", () => {
    const fire = rowsFor("Fire Doors");
    expect(fire).toHaveLength(1);
    expect(fire[0]).toMatchObject({ quantity: null, unit: null, asbestosContent: "Assumed", category: "friable" });
    expect(fire[0].notes).toContain("No quantity in the document");
  });

  it("records the page each material was read from", () => {
    expect(rowsFor("Drywall Joint Compound")[0].sourcePage).toBe(1);
    expect(rowsFor("Caulk - White")[0].sourcePage).toBe(2);
    expect(rowsFor("Gaskets")[0].sourcePage).toBe(4);
  });

  it("never fills in a work area the report doesn't name", () => {
    expect(rowsFor("Caulk - White")[0].workArea).toBeNull();
    expect(rowsFor("Floor Mastic - Black")[0].workArea).toBeNull();
  });
});
