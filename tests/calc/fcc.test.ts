// f/cc from the pilot firm's real counts (Test jobs B, D, E, F), with the
// CLAUDE.md formula. Field blanks on every one of those days were 0/100.
import { describe, expect, it } from "vitest";
import { blankDensity, blankText, clearancePasses, fibersPerCc, resultText } from "@/lib/calc/fcc";

const NO_BLANK_FIBERS = blankDensity([
  { fibers: 0, fields: 100 },
  { fibers: 0, fields: 100 },
]);

describe("f/cc (fibers counted, blank subtracted)", () => {
  it("Test job D: 2.5 fibers / 100 fields on 1,282.5 L is about 0.0010 f/cc", () => {
    const fcc = fibersPerCc({ fibers: 2.5, fields: 100 }, NO_BLANK_FIBERS, 1282.5);
    expect(fcc).toBeCloseTo(0.000956, 6);
    expect(fcc.toFixed(4)).toBe("0.0010");
    expect(resultText(fcc)).toBe("<0.01");
  });

  it("Test job F: 8.5 / 100 on 1,200 L ≈ 0.0035; background 1.5 / 100 on 360 L ≈ 0.0020", () => {
    expect(fibersPerCc({ fibers: 8.5, fields: 100 }, NO_BLANK_FIBERS, 1200)).toBeCloseTo(0.003474, 6);
    expect(fibersPerCc({ fibers: 1.5, fields: 100 }, NO_BLANK_FIBERS, 360)).toBeCloseTo(0.002044, 6);
  });

  it("Test jobs B and E: 4 / 100 on 720 L ≈ 0.0027; 7.5 / 100 on 1,215 L ≈ 0.0030", () => {
    expect(fibersPerCc({ fibers: 4, fields: 100 }, NO_BLANK_FIBERS, 720)).toBeCloseTo(0.002725, 6);
    expect(fibersPerCc({ fibers: 7.5, fields: 100 }, NO_BLANK_FIBERS, 1215)).toBeCloseTo(0.003027, 6);
  });

  it("the blank is subtracted as fibers per field (1 fiber / 100 fields lowers D's result)", () => {
    const withBlank = fibersPerCc({ fibers: 2.5, fields: 100 }, blankDensity([{ fibers: 1, fields: 100 }]), 1282.5);
    expect(withBlank).toBeCloseTo(0.000574, 6);
  });

  it("the tech can count a different number of fields", () => {
    // 5 fibers in 200 fields is the same density as 2.5 in 100.
    expect(fibersPerCc({ fibers: 5, fields: 200 }, NO_BLANK_FIBERS, 1282.5)).toBeCloseTo(0.000956, 6);
  });

  it("two blanks: their average density is subtracted", () => {
    expect(blankDensity([{ fibers: 1, fields: 100 }, { fibers: 0, fields: 100 }])).toBe(0.005);
  });

  it("no field blank counted: refused, never assumed 0", () => {
    expect(() => blankDensity([])).toThrow(/No field blank/);
  });

  it("refuses impossible counts and volumes", () => {
    expect(() => fibersPerCc({ fibers: -1, fields: 100 }, 0, 1000)).toThrow();
    expect(() => fibersPerCc({ fibers: 2.3, fields: 100 }, 0, 1000)).toThrow(/halves/);
    expect(() => fibersPerCc({ fibers: 2, fields: 0 }, 0, 1000)).toThrow();
    expect(() => fibersPerCc({ fibers: 2, fields: 100 }, 0, 0)).toThrow();
  });
});

describe("how results print", () => {
  it('below 0.01 prints "<0.01"; at or above prints 4 decimals', () => {
    expect(resultText(0.0035)).toBe("<0.01");
    expect(resultText(0.01)).toBe("0.0100");
    expect(resultText(0.0234)).toBe("0.0234");
  });

  it('a field blank with no fibers prints "NFO"', () => {
    expect(blankText({ fibers: 0, fields: 100 })).toBe("NFO");
    expect(blankText({ fibers: 1, fields: 100 })).toBe("1 fibers / 100 fields");
  });
});

describe("clearance", () => {
  it("Test job E: five clearance samples all below 0.01 pass", () => {
    const results = [4.5, 7.5, 3.5, 5.5, 2.5].map((fibers) => fibersPerCc({ fibers, fields: 100 }, NO_BLANK_FIBERS, 1215));
    expect(clearancePasses(results)).toBe(true);
  });
  it("one sample at 0.01 or above fails it; no results can't be judged", () => {
    expect(clearancePasses([0.003, 0.012])).toBe(false);
    expect(() => clearancePasses([])).toThrow();
  });
});
