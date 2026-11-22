import { describe, expect, it } from "vitest";
import { clockToMinutes, minutesBetween } from "@/lib/calc/time";

describe("minutesBetween", () => {
  // Pilot firm sample report (Test job B): the data sheet said 80 for both.
  it("11:10 to 12:36 is 86 minutes", () => {
    expect(minutesBetween("11:10", "12:36")).toBe(86);
  });
  it("11:10 to 12:35 is 85 minutes", () => {
    expect(minutesBetween("11:10", "12:35")).toBe(85);
  });

  // Test job A field records.
  it("06:21 to 11:05 is 284 minutes (the sheet typed 2,844)", () => {
    expect(minutesBetween("06:21", "11:05")).toBe(284);
  });
  it("06:20 to 11:00 is 280 minutes and 11:30 to 14:30 is 180", () => {
    expect(minutesBetween("06:20", "11:00")).toBe(280);
    expect(minutesBetween("11:30", "14:30")).toBe(180);
  });

  // AI drafting example.
  it("6:30 to 14:20 is 470 minutes and 6:35 to 14:24 is 469", () => {
    expect(minutesBetween("06:30", "14:20")).toBe(470);
    expect(minutesBetween("06:35", "14:24")).toBe(469);
  });

  it("refuses a stop time before the start instead of guessing", () => {
    expect(() => minutesBetween("14:30", "06:00")).toThrow(/before start/);
  });
});

describe("clockToMinutes", () => {
  it("reads 24-hour times", () => {
    expect(clockToMinutes("00:00")).toBe(0);
    expect(clockToMinutes("23:59")).toBe(1439);
  });
  it("refuses times it cannot read", () => {
    for (const bad of ["6:20", "24:00", "12:60", "", "2:20pm"]) {
      expect(() => clockToMinutes(bad)).toThrow(/not a valid/);
    }
  });
});
