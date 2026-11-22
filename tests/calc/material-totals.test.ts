import { describe, expect, it } from "vitest";
import { totalsByMaterial } from "@/lib/calc/material-totals";

describe("totalsByMaterial", () => {
  it("adds quantities per material and unit", () => {
    const totals = totalsByMaterial([
      { material: "Duct mastic", quantity: 350, unit: "LF" },
      { material: "Duct mastic", quantity: 252, unit: "LF" },
      { material: "Duct mastic", quantity: 315, unit: "LF" },
      { material: "Stucco", quantity: 60, unit: "SF" },
    ]);
    expect(totals).toEqual([
      { material: "Duct mastic", unit: "LF", total: 917, rowCount: 3 },
      { material: "Stucco", unit: "SF", total: 60, rowCount: 1 },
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
