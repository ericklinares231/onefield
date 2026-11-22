import { describe, expect, it } from "vitest";
import { totalHoursOnSite } from "@/lib/calc/hours";

describe("totalHoursOnSite", () => {
  it("06:00 to 14:30 with a 30-minute lunch is 8.0 hours", () => {
    expect(totalHoursOnSite("06:00", "14:30", 30)).toBe(8);
  });
  it("counts no lunch when the tech confirms 0 minutes", () => {
    expect(totalHoursOnSite("06:00", "14:30", 0)).toBe(8.5);
  });
  it("refuses a missing or invalid lunch value", () => {
    expect(() => totalHoursOnSite("06:00", "14:30", Number.NaN)).toThrow(/Lunch/);
    expect(() => totalHoursOnSite("06:00", "14:30", -5)).toThrow(/Lunch/);
  });
  it("refuses a lunch as long as the whole visit", () => {
    expect(() => totalHoursOnSite("06:00", "06:30", 30)).toThrow(/not shorter/);
  });
});
