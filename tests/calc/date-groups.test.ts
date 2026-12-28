import { describe, expect, it } from "vitest";
import { activityGroup, groupJobs } from "@/lib/calc/date-groups";

// Local times (the sidebar runs in the reader's time zone): built with the local Date constructor.
const at = (y: number, m: number, d: number, h = 12, min = 0) => new Date(y, m - 1, d, h, min).toISOString();
const now = new Date(2026, 11, 27, 9, 30); // Sun Dec 27, 2026, 9:30 local

describe("activityGroup", () => {
  it("earlier today, even just after midnight, is Today", () => {
    expect(activityGroup(at(2026, 12, 27, 0, 5), now)).toBe("Today");
    expect(activityGroup(at(2026, 12, 27, 9, 0), now)).toBe("Today");
  });
  it("late last night is Yesterday, not Today (calendar days, not 24 hours)", () => {
    expect(activityGroup(at(2026, 12, 26, 23, 50), now)).toBe("Yesterday");
    expect(activityGroup(at(2026, 12, 26, 0, 1), now)).toBe("Yesterday");
  });
  it("2 to 7 days back is This week", () => {
    expect(activityGroup(at(2026, 12, 25), now)).toBe("This week");
    expect(activityGroup(at(2026, 12, 20), now)).toBe("This week");
  });
  it("8 to 30 days back is This month; before that Older", () => {
    expect(activityGroup(at(2026, 12, 19), now)).toBe("This month");
    expect(activityGroup(at(2026, 11, 27), now)).toBe("This month");
    expect(activityGroup(at(2026, 11, 26), now)).toBe("Older");
  });
  it("a time later than now (another device's clock) counts as Today", () => {
    expect(activityGroup(at(2026, 12, 27, 18), now)).toBe("Today");
  });
  it("a missing time fails loudly instead of guessing a group", () => {
    expect(() => activityGroup("", now)).toThrow();
  });
});

describe("groupJobs", () => {
  it("groups in order, newest first, closed jobs last whatever their date", () => {
    const jobs = [
      { id: "old", lastActivity: at(2026, 10, 1), closed: false },
      { id: "done", lastActivity: at(2026, 12, 27, 8), closed: true },
      { id: "today-early", lastActivity: at(2026, 12, 27, 7), closed: false },
      { id: "today-late", lastActivity: at(2026, 12, 27, 9), closed: false },
      { id: "week", lastActivity: at(2026, 12, 23), closed: false },
    ];
    expect(groupJobs(jobs, now).map((g) => [g.group, g.jobs.map((j) => j.id)])).toEqual([
      ["Today", ["today-late", "today-early"]],
      ["This week", ["week"]],
      ["Older", ["old"]],
      ["Closed", ["done"]],
    ]);
  });
  it("no jobs, no groups", () => {
    expect(groupJobs([], now)).toEqual([]);
  });
});
