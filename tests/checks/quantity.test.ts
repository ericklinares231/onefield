import { describe, expect, it } from "vitest";
import { readQuantity } from "@/lib/checks/quantity";

describe("a typed quantity and unit", () => {
  it("reads a number with its unit", () => {
    expect(readQuantity("820", "SF")).toEqual({ ok: true, quantity: 820, unit: "SF" });
    expect(readQuantity("1,360", "each")).toEqual({ ok: true, quantity: 1360, unit: "each" });
  });

  it("neither is fine: no quantity stated", () => {
    expect(readQuantity("", "")).toEqual({ ok: true, quantity: null, unit: null });
    expect(readQuantity(null, null)).toEqual({ ok: true, quantity: null, unit: null });
  });

  it("never guesses a missing unit or number", () => {
    expect(readQuantity("820", "").ok).toBe(false);
    expect(readQuantity("", "SF").ok).toBe(false);
    expect(readQuantity("0", "SF").ok).toBe(false);
    expect(readQuantity("about 800", "SF").ok).toBe(false);
    // Odd input (commas, units in the box, negatives) is in what-users-try.test.ts.
  });
});
