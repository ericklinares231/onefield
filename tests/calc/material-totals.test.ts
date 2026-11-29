import { describe, expect, it } from "vitest";
import { totalsByMaterial } from "@/lib/calc/material-totals";

describe("totalsByMaterial", () => {
  it("adds quantities per material and unit", () => {
    // Square footage from the pilot firm's jobs: floor tile 150 SF (B) and 600 SF (D);
    // drywall and joint compound 5,200 SF (E) and 125 SF (F).
    const totals = totalsByMaterial([
      { material: "Floor tile", quantity: 150, unit: "SF" },
      { material: "Floor tile", quantity: 600, unit: "SF" },
      { material: "Drywall and joint compound", quantity: 5200, unit: "SF" },
      { material: "Drywall and joint compound", quantity: 125, unit: "SF" },
    ]);
    expect(totals).toEqual([
      { material: "Floor tile", unit: "SF", total: 750, rowCount: 2 },
      { material: "Drywall and joint compound", unit: "SF", total: 5325, rowCount: 2 },
    ]);
  });

  it("keeps different units apart and skips rows with no quantity", () => {
    const totals = totalsByMaterial([
      { material: "Caulk", quantity: 10, unit: "LF" },
      { material: "Caulk", quantity: 4, unit: "each" },
      { material: "Caulk", quantity: null, unit: null },
    ]);
    expect(totals.map((t) => [t.unit, t.total])).toEqual([
      ["LF", 10],
      ["each", 4],
    ]);
  });

  it("does not show floating-point noise", () => {
    const [t] = totalsByMaterial([
      { material: "Tar", quantity: 0.1, unit: "SF" },
      { material: "Tar", quantity: 0.2, unit: "SF" },
    ]);
    expect(t.total).toBe(0.3);
  });
});
