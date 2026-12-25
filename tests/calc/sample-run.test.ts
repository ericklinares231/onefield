import { describe, expect, it } from "vitest";
import { sampleRun } from "@/lib/calc/sample-run";

// Taps stored in UTC; the phone was on US Eastern time (-240 in October, -300 in November).
const run = (start: string, stop: string, pre: number, post: number, offset = -240) =>
  sampleRun({ startedAt: start, stoppedAt: stop, utcOffsetMinutes: offset, flowPreLpm: pre, flowPostLpm: post });

describe("a sample's run, worked out from the taps", () => {
  it("Test job B: 10:00 to 11:00 at 12.0 LPM is 60 min, 720 L", () => {
    const r = run("2026-10-03T14:00:12Z", "2026-10-03T15:00:40Z", 12, 12);
    expect(r).toMatchObject({ startClock: "10:00", stopClock: "11:00", minutes: 60, litres: 720 });
    expect(r.working).toBe("10:00 → 11:00 = 60 min × 12.0 LPM = 720 L");
    expect(r.drift.flagged).toBe(false);
  });

  it("Test job B: 11:10 to 12:36 at 15.0 LPM is 86 min, 1,290 L (the sheet typed 80)", () => {
    expect(run("2026-10-03T15:10:00Z", "2026-10-03T16:36:00Z", 15, 15)).toMatchObject({ minutes: 86, litres: 1290 });
  });

  it("Test job D: 11:00 to 12:35 at 13.5 LPM is 95 min, 1,282.5 L (not rounded to 1,283)", () => {
    const r = run("2026-11-25T16:00:00Z", "2026-11-25T17:35:00Z", 13.5, 13.5, -300);
    expect(r).toMatchObject({ startClock: "11:00", minutes: 95, litres: 1282.5 });
    expect(r.working).toBe("11:00 → 12:35 = 95 min × 13.5 LPM = 1,282.5 L");
  });

  it("Test job F: 15:05 to 15:41 at 10.0 LPM is 36 min, 360 L", () => {
    expect(run("2026-10-29T19:05:00Z", "2026-10-29T19:41:00Z", 10, 10)).toMatchObject({ minutes: 36, litres: 360 });
  });

  it("a pre/post flow change over 5% is flagged and the average is shown with both flows", () => {
    // AI drafting example: 4.0 → 3.0 LPM, 25% drop.
    const r = run("2026-11-25T11:30:00Z", "2026-11-25T19:20:00Z", 4, 3, -300);
    expect(r.drift.flagged).toBe(true);
    expect(r.driftNote).toBe("Flow changed 25% (4.0 to 3.0 LPM), over the 5% limit.");
    expect(r.averageLpm).toBe(3.5);
    expect(r.working).toBe("06:30 → 14:20 = 470 min × 3.5 LPM (average of 4.0 and 3.0) = 1,645 L");
  });
});
