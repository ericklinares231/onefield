// Visit details: the daily report header. Total hours are calculated; nothing
// is left blank silently.
import { describe, expect, it } from "vitest";
import { checkDetails, describeHours, detailChanges, detailFlags, localClock, localDate } from "@/lib/checks/visit-details";

const ok = { address: "1 Test St, Laurel, MD 20707", from: "06:00", to: "14:30", lunch: 30, mileage: "42", expenses: "none" };

describe("visit details", () => {
  it("06:00 to 14:30 with a 30-minute lunch is 8.0 hours, worked out in words", () => {
    const r = checkDetails(ok);
    expect(r).toMatchObject({ ok: true, details: { workedMinutes: 480, mileage: 42, expenses: 0 } });
    expect(describeHours("06:00", "14:30", 30)).toBe("8.0 h (510 min on site − 30 min lunch = 480 min)");
  });

  it("lunch must be tapped: blank is not 'no lunch'", () => {
    expect(checkDetails({ ...ok, lunch: null })).toEqual({ ok: false, problem: "Tap the lunch time, or No lunch." });
    expect(checkDetails({ ...ok, lunch: 0 })).toMatchObject({ ok: true, details: { workedMinutes: 510 } });
  });

  it("mileage and expenses: a number or a tapped None, never blank", () => {
    expect(checkDetails({ ...ok, mileage: "" })).toEqual({ ok: false, problem: "Enter the mileage, or tap None." });
    expect(checkDetails({ ...ok, expenses: "" })).toEqual({ ok: false, problem: "Enter the expenses, or tap None." });
    expect(checkDetails({ ...ok, expenses: "$45.20" })).toMatchObject({ ok: true, details: { expenses: 45.2 } });
  });

  it("matches the tap times in the phone's time zone, and flags edits and a changed address", () => {
    const visit = { checkedInAt: "2026-11-12T11:03:00Z", checkedOutAt: "2026-11-12T19:30:00Z" };
    expect(localClock(visit.checkedInAt, -300)).toBe("06:03"); // New York in November
    expect(localDate("2026-11-13T02:00:00Z", -300)).toBe("2026-11-12");
    const saved = { address: "1 Test St, Laurel, MD 20707", from: "06:00", to: "14:30", lunch: 30, mileage: 0, expenses: 0, workedMinutes: 480, utcOffsetMinutes: -300 };
    expect(detailFlags(saved, visit, "1 TEST ST, LAUREL, MD 20707")).toEqual(['"From" edited: check-in tap said 06:03.']);
    expect(detailFlags({ ...saved, from: "06:03", address: "2 Other St" }, visit, "1 Test St, Laurel, MD 20707")).toEqual([
      "Address changed by the tech (job record: 1 Test St, Laurel, MD 20707).",
    ]);
  });

  it("an edit says what changed", () => {
    const before = { address: "1 Test St", from: "06:00", to: "14:30", lunch: 30, mileage: 0, expenses: 0 };
    expect(detailChanges(before, { ...before, mileage: 42, lunch: 0 })).toEqual(["Lunch: 30 min → No lunch", "Mileage: None → 42"]);
    expect(detailChanges(before, before)).toEqual([]);
  });
});
