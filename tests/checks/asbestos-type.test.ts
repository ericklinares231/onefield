import { describe, expect, it } from "vitest";
import { asbestosTypeText, isNotApplicable, normalizeAsbestosType } from "@/lib/checks/asbestos-type";

describe("asbestos type: N/A (not applicable) vs blank (not stated)", () => {
  it("recognises N/A however it's typed", () => {
    for (const v of ["N/A", "n/a", "NA", "na", " n / a ", "N/A.", "Not applicable", "not  applicable"]) {
      expect(isNotApplicable(v), v).toBe(true);
    }
  });

  it("doesn't mistake a real type for N/A", () => {
    for (const v of ["2% chrysotile", "Assumed", "Non-asbestos", "NAD", "", null]) {
      expect(isNotApplicable(v), String(v)).toBe(false);
    }
  });

  it("saves every way of writing N/A as N/A; a blank stays blank (not stated)", () => {
    expect(normalizeAsbestosType("n/a")).toBe("N/A");
    expect(normalizeAsbestosType("not applicable")).toBe("N/A");
    expect(normalizeAsbestosType("  2–8% chrysotile ")).toBe("2–8% chrysotile");
    expect(normalizeAsbestosType("   ")).toBeNull();
    expect(normalizeAsbestosType(null)).toBeNull();
  });

  it("the material card shows N/A as an answer", () => {
    expect(asbestosTypeText("N/A")).toBe("Asbestos type: N/A");
    expect(asbestosTypeText("2% chrysotile")).toBe("2% chrysotile");
    expect(asbestosTypeText(null)).toBeNull();
  });
});
