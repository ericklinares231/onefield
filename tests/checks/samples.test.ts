import { describe, expect, it } from "vitest";
import { clearanceMinimum, readFlow, readSquareFeet, sampleFlags, type SampleForFlags } from "@/lib/checks/samples";

describe("readFlow: the pump flow as typed", () => {
  it("reads the pilot firm's flows", () => {
    for (const [typed, lpm] of [["12", 12], ["12.0", 12], ["13.5", 13.5], ["10.0", 10], ["15.0", 15], ["4.25", 4.25]] as const) {
      expect(readFlow(typed)).toEqual({ ok: true, lpm });
    }
  });
  it("never guesses: blank, 0, letters, a comma or a huge number are refused with plain words", () => {
    expect(readFlow("")).toMatchObject({ ok: false, problem: "Enter the pump flow in LPM." });
    expect(readFlow("0")).toMatchObject({ ok: false });
    expect(readFlow("12 lpm")).toMatchObject({ ok: false });
    expect(readFlow("13,5")).toEqual({ ok: false, problem: "Use a dot for decimals (13.5)." });
    expect(readFlow("135")).toMatchObject({ ok: false });
    expect(readFlow("-12")).toMatchObject({ ok: false });
  });
});

describe("readSquareFeet: containment size as typed", () => {
  it("reads whole square feet, with or without commas or SF", () => {
    expect(readSquareFeet("150")).toEqual({ ok: true, squareFeet: 150 });
    expect(readSquareFeet("1,500")).toEqual({ ok: true, squareFeet: 1500 });
    expect(readSquareFeet("5200 SF")).toEqual({ ok: true, squareFeet: 5200 });
  });
  it("refuses blanks, decimals, zero and odd input", () => {
    for (const bad of ["", "0", "150.5", "1,50", "about 200", "-5"]) expect(readSquareFeet(bad), bad).toMatchObject({ ok: false });
  });
});

describe("sampleFlags", () => {
  const base: SampleForFlags = {
    purpose: "background",
    calibratedAt: "2026-10-29T18:00:00Z",
    startedAt: "2026-10-29T18:05:00Z",
    startEnteredLater: false,
    startReason: null,
    stopEnteredLater: false,
    stopReason: null,
  };

  it("calibrated before the start: nothing to flag", () => {
    expect(sampleFlags(base)).toEqual([]);
  });

  it("Test job F: a background sample started (15:05) before the only pump setup (18:00) is flagged", () => {
    expect(sampleFlags({ ...base, startedAt: "2026-10-29T19:05:00Z", calibratedAt: "2026-10-29T22:00:00Z" })).toEqual([
      { level: "review", text: "The sample started before the pump was calibrated." },
    ]);
  });

  it("no calibration recorded is flagged; a field blank has no pump, so no flag", () => {
    expect(sampleFlags({ ...base, calibratedAt: null })).toEqual([{ level: "review", text: "No pump calibration recorded before this sample." }]);
    expect(sampleFlags({ ...base, purpose: "blank", calibratedAt: null, startedAt: null })).toEqual([]);
  });

  it("times entered later are flagged with their reason", () => {
    const flags = sampleFlags({ ...base, stopEnteredLater: true, stopReason: "Forgot to tap Stop" });
    expect(flags).toContainEqual({ level: "review", text: "Stop time entered later: Forgot to tap Stop" });
  });
});

describe("clearance samples needed by containment size (pilot firm's IH defaults)", () => {
  it("under 1,500 SF 2; under 5,000 SF 3; 5,000 SF and up 4", () => {
    expect(clearanceMinimum(125)).toBe(2);
    expect(clearanceMinimum(1499)).toBe(2);
    expect(clearanceMinimum(1500)).toBe(3);
    expect(clearanceMinimum(4999)).toBe(3);
    expect(clearanceMinimum(5000)).toBe(4);
    expect(clearanceMinimum(5200)).toBe(4);
  });
  it("refuses a size that isn't whole square feet above 0", () => {
    expect(() => clearanceMinimum(0)).toThrow();
    expect(() => clearanceMinimum(12.5)).toThrow();
  });
});
