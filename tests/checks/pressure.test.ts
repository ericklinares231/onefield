import { describe, expect, it } from "vitest";
import { checkPressure, formatReading, readTypedManometer } from "@/lib/checks/pressure";

describe("checkPressure", () => {
  it("passes -0.022 and exactly -0.020", () => {
    expect(checkPressure({ reading: -0.022 }).status).toBe("pass");
    expect(checkPressure({ reading: -0.02 }).status).toBe("pass");
  });
  it("flags anything less negative than -0.020", () => {
    expect(checkPressure({ reading: -0.019 }).status).toBe("fail");
    expect(checkPressure({ reading: -0.015 }).status).toBe("fail");
    expect(checkPressure({ reading: 0 }).status).toBe("fail");
    expect(checkPressure({ reading: 0.022 }).status).toBe("fail");
  });
  it("records no manometer as its own answer, never a pass", () => {
    expect(checkPressure({ noManometer: true })).toEqual({ status: "no-manometer" });
  });
  it("refuses a reading that isn't a number", () => {
    expect(() => checkPressure({ reading: Number.NaN })).toThrow(/not a number/);
  });
});

describe("readTypedManometer", () => {
  it("reads a typed value as entered", () => {
    expect(readTypedManometer("-0.022")).toEqual({ ok: true, reading: -0.022, looksPositive: false });
    expect(readTypedManometer(" -.024 ")).toEqual({ ok: true, reading: -0.024, looksPositive: false });
  });
  it("keeps a positive value as typed but marks it, instead of adding a minus sign", () => {
    expect(readTypedManometer("0.022")).toEqual({ ok: true, reading: 0.022, looksPositive: true });
  });
  it("refuses blanks, words, more than 3 decimals and out-of-range values", () => {
    expect(readTypedManometer("").ok).toBe(false);
    expect(readTypedManometer("low").ok).toBe(false);
    expect(readTypedManometer("-0.0225").ok).toBe(false);
    expect(readTypedManometer("-12").ok).toBe(false);
  });
});

describe("formatReading", () => {
  it("shows three decimals and the unit", () => {
    expect(formatReading(-0.02)).toBe("-0.020 in. w.c.");
  });
});
