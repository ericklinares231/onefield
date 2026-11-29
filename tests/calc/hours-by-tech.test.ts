import { describe, expect, it } from "vitest";
import { hoursByTech, hoursText, type VisitForHours, weekBefore, weekOf } from "@/lib/calc/hours-by-tech";
import { localDate } from "@/lib/checks/visit-details";

const visit = (over: Partial<VisitForHours>): VisitForHours => ({
  techId: "t1",
  techName: "Tech A",
  checkedInAt: "2026-11-24T11:00:00Z",
  checkedOutAt: "2026-11-24T19:30:00Z",
  details: { reportDate: "2026-11-24", from: "06:00", to: "14:30", lunch: 30 },
  ...over,
});

describe("weekOf: weeks run Monday to Sunday", () => {
  it("finds the Monday", () => {
    expect(weekOf("2026-11-23")).toBe("2026-11-23"); // Monday
    expect(weekOf("2026-11-26")).toBe("2026-11-23"); // Thursday
    expect(weekOf("2026-11-29")).toBe("2026-11-23"); // Sunday
    expect(weekOf("2026-11-30")).toBe("2026-11-30"); // next Monday
  });
  it("crosses a month and a year", () => {
    expect(weekOf("2027-01-01")).toBe("2026-12-28");
    expect(weekBefore("2026-11-23")).toBe("2026-11-16");
  });
  it("refuses something that isn't a date", () => {
    expect(() => weekOf("Nov 23")).toThrow();
  });
});

describe("hoursByTech", () => {
  const weeks = ["2026-11-23", "2026-11-16"];

  it("06:00–14:30 with 30 min lunch is 8 hours (same rule as the daily report)", () => {
    const [a] = hoursByTech([visit({})], weeks, 300);
    expect(a.weeks["2026-11-23"]).toEqual({ hours: 8, withoutDetails: 0 });
  });

  it("adds a tech's visits in the same week and keeps weeks apart", () => {
    const rows = hoursByTech(
      [
        visit({}),
        visit({ details: { reportDate: "2026-11-25", from: "06:30", to: "14:20", lunch: 0 } }), // 470 min
        visit({ details: { reportDate: "2026-11-18", from: "07:00", to: "15:00", lunch: 30 } }),
      ],
      weeks,
      300,
    );
    expect(rows[0].weeks["2026-11-23"].hours).toBeCloseTo(8 + 470 / 60, 10);
    expect(rows[0].weeks["2026-11-16"].hours).toBe(7.5);
  });

  it("a checked-out visit without details is counted, never estimated", () => {
    const [a] = hoursByTech([visit({}), visit({ details: null })], weeks, 300);
    expect(a.weeks["2026-11-23"]).toEqual({ hours: 8, withoutDetails: 1 });
  });

  it("an open visit (still on site) isn't counted yet, even with details saved early", () => {
    expect(hoursByTech([visit({ details: null, checkedOutAt: null })], weeks, 300)).toEqual([]);
    expect(hoursByTech([visit({ checkedOutAt: null })], weeks, 300)).toEqual([]);
  });

  it("a visit without details goes in the week of its local check-in date, not the UTC date", () => {
    // Sunday Nov 22, 7:30 pm Eastern = 00:30 UTC Monday Nov 23.
    const late = visit({ details: null, checkedInAt: "2026-11-23T00:30:00Z", checkedOutAt: "2026-11-23T02:00:00Z" });
    expect(hoursByTech([late], weeks, 300)[0].weeks).toEqual({ "2026-11-16": { hours: 0, withoutDetails: 1 } });
    // The shared helper takes minutes ahead of UTC (Eastern: -300).
    expect(localDate("2026-11-23T00:30:00Z", -300)).toBe("2026-11-22");
    expect(localDate("2026-11-23T00:30:00Z", 60)).toBe("2026-11-23");
  });

  it("visits outside the weeks shown are left out", () => {
    expect(hoursByTech([visit({ details: { reportDate: "2026-11-02", from: "06:00", to: "14:00", lunch: 0 } })], weeks, 300)).toEqual([]);
  });

  it("one row per tech, in name order", () => {
    const rows = hoursByTech([visit({ techId: "t2", techName: "Tech B" }), visit({})], weeks, 300);
    expect(rows.map((r) => r.techName)).toEqual(["Tech A", "Tech B"]);
  });

  it("shows hours as worked out", () => {
    expect(hoursText(8)).toBe("8 h");
    expect(hoursText(32.5)).toBe("32.5 h");
    expect(hoursText(8 + 470 / 60)).toBe("15.83 h");
  });
});
