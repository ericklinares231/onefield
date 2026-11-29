import { describe, expect, it } from "vitest";
import { asbestosTypeText, isNotApplicable } from "@/lib/checks/asbestos-type";

describe("asbestos type: N/A (not applicable) vs blank (not stated)", () => {
  it("recognises N/A written with a slash, or spelled out", () => {
    for (const v of ["N/A", "n/a", " n / a ", "N/A.", "Not applicable", "not  applicable"]) {
      expect(isNotApplicable(v), v).toBe(true);
    }
  });

  it('a bare "NA" is not N/A: on lab reports it usually means "not analyzed"', () => {
    for (const v of ["NA", "na", "n a", "NAD"]) {
      expect(isNotApplicable(v), v).toBe(false);
    }
  });

  it("doesn't mistake a real type for N/A", () => {
    for (const v of ["2% chrysotile", "Assumed", "Non-asbestos", "", null]) {
      expect(isNotApplicable(v), String(v)).toBe(false);
    }
  });

  it("the material card shows N/A as an answer; anything else as typed", () => {
    expect(asbestosTypeText("N/A")).toBe("Asbestos type: N/A");
    expect(asbestosTypeText("NA")).toBe("NA");
    expect(asbestosTypeText("2% chrysotile")).toBe("2% chrysotile");
    expect(asbestosTypeText(null)).toBeNull();
  });
});
