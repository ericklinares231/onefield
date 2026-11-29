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

  // Test job F (one-day monitoring + clearance): background, area, clearance.
  it("15:05 to 15:41 is 36 minutes; 15:50 to 17:50 is 120; 15:52 to 17:51 is 119; 18:05 to 19:25 is 80", () => {
    expect(minutesBetween("15:05", "15:41")).toBe(36);
    expect(minutesBetween("15:50", "17:50")).toBe(120);
    expect(minutesBetween("15:52", "17:51")).toBe(119);
    expect(minutesBetween("18:05", "19:25")).toBe(80);
  });

  // Test jobs D and E (clearances): pumps started a few minutes apart.
  it("11:00 to 12:35 is 95 minutes and 11:03 to 12:36 is 93; 12:40 to 14:10 is 90", () => {
    expect(minutesBetween("11:00", "12:35")).toBe(95);
    expect(minutesBetween("11:03", "12:36")).toBe(93);
    expect(minutesBetween("12:40", "14:10")).toBe(90);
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
