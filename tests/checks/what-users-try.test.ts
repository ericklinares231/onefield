// "What users will try": odd input a tech types or taps on a real phone.
// Every case must end in a clear answer or a plain-words problem, never a
// crash, a silent default or a guessed value. List: docs/launch/edge-case-tests.md.
import { describe, expect, it } from "vitest";
import { clockToMinutes, minutesBetween } from "@/lib/calc/time";
import { totalHoursOnSite } from "@/lib/calc/hours";
import { averageFlow, sampleVolumeLitres } from "@/lib/calc/volume";
import { checkFlowDrift } from "@/lib/checks/flow-drift";
import { checkPressure, readTypedManometer } from "@/lib/checks/pressure";
import { checkLaterTime, checkTapTime } from "@/lib/checks/tap-time";

describe("manometer: odd things typed into the box", () => {
  it("reads a value with spaces around it", () => {
    expect(readTypedManometer("  -0.022  ")).toEqual({ ok: true, reading: -0.022, looksPositive: false });
  });

  it("refuses a comma as the decimal point instead of guessing", () => {
    expect(readTypedManometer("-0,022").ok).toBe(false);
  });

  it("refuses units typed into the box", () => {
    expect(readTypedManometer("-0.022 in").ok).toBe(false);
    expect(readTypedManometer("-0.022\"").ok).toBe(false);
  });

  it("refuses a double minus, a pasted typographic minus and emoji", () => {
    expect(readTypedManometer("--0.022").ok).toBe(false);
    expect(readTypedManometer("−0.022").ok).toBe(false); // − pasted from a document
    expect(readTypedManometer("-0.022 👍").ok).toBe(false);
  });

  it("reads zero as a reading that fails, not as 'no manometer'", () => {
    const typed = readTypedManometer("0");
    expect(typed).toEqual({ ok: true, reading: 0, looksPositive: false });
    expect(checkPressure({ reading: 0 }).status).toBe("fail");
  });

  it("refuses a huge number", () => {
    expect(readTypedManometer("-25").ok).toBe(false);
    expect(readTypedManometer("100000").ok).toBe(false);
  });
});

describe("pump flows and volumes: zero, negative, huge, not a number", () => {
  it("refuses a zero or negative flow", () => {
    expect(() => averageFlow(0, 4)).toThrow();
    expect(() => averageFlow(4, -3)).toThrow();
  });

  it("refuses a flow that isn't a number", () => {
    expect(() => averageFlow(Number.NaN, 4)).toThrow();
    expect(() => averageFlow(4, Number.POSITIVE_INFINITY)).toThrow();
  });

  it("refuses zero, negative or part minutes", () => {
    expect(() => sampleVolumeLitres(0, 3.5)).toThrow();
    expect(() => sampleVolumeLitres(-280, 5.5)).toThrow();
    expect(() => sampleVolumeLitres(280.5, 5.5)).toThrow();
  });

  it("calculates a typo-sized time as typed, so the times check can flag it", () => {
    // 2,844 minutes is what the sheet typed for 06:21 to 11:05 (really 284).
    // The volume function doesn't guess; the minutes-vs-times check catches it.
    expect(sampleVolumeLitres(2844, 5.5)).toBe(15642);
    expect(minutesBetween("06:21", "11:05")).toBe(284);
  });

  it("refuses a flow change limit that isn't a fraction", () => {
    expect(() => checkFlowDrift(4, 3, 5)).toThrow(); // 5 instead of 0.05
    expect(() => checkFlowDrift(4, 3, 0)).toThrow();
  });
});

describe("clock times and hours", () => {
  it("refuses times typed without a leading zero, with am/pm or past 23:59", () => {
    expect(() => clockToMinutes("6:20")).toThrow();
    expect(() => clockToMinutes("06:20 pm")).toThrow();
    expect(() => clockToMinutes("24:00")).toThrow();
    expect(() => clockToMinutes("")).toThrow();
  });

  it("refuses a visit that crosses midnight instead of guessing", () => {
    expect(() => totalHoursOnSite("22:00", "02:00", 0)).toThrow();
  });

  it("refuses a negative or part-minute lunch", () => {
    expect(() => totalHoursOnSite("06:00", "14:30", -30)).toThrow();
    expect(() => totalHoursOnSite("06:00", "14:30", 30.5)).toThrow();
  });

  it("refuses check-out before check-in", () => {
    expect(() => totalHoursOnSite("14:30", "06:00", 30)).toThrow();
  });
});

describe("tap times from a phone with a wrong clock", () => {
  const now = Date.parse("2026-11-12T15:00:00Z");
  const checkedIn = Date.parse("2026-11-12T11:00:00Z");

  it("refuses a phone clock a day ahead", () => {
    expect(checkTapTime("2026-11-13T15:00:00Z", now)).toEqual({ problem: "future" });
  });

  it("refuses an empty or garbled time", () => {
    expect(checkTapTime("", now)).toEqual({ problem: "bad-time" });
    expect(checkLaterTime("6:20am", now, checkedIn)).toEqual({ problem: "bad-time" });
  });

  it("refuses 'this happened earlier' with a time before check-in", () => {
    expect(checkLaterTime("2026-11-12T10:59:00Z", now, checkedIn)).toEqual({ problem: "before-check-in" });
  });
});
