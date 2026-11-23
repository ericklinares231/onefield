import { describe, expect, it } from "vitest";
import { checkLaterTime, checkTapTime } from "@/lib/checks/tap-time";

const now = Date.parse("2026-11-12T11:00:00Z");

describe("checkTapTime", () => {
  it("accepts a tap from a few seconds ago", () => {
    expect(checkTapTime("2026-11-12T10:59:50Z", now)).toEqual({ at: new Date("2026-11-12T10:59:50Z") });
  });
  it("keeps the real time of a save retried an hour later", () => {
    expect(checkTapTime("2026-11-12T10:00:00Z", now)).toHaveProperty("at");
  });
  it("allows a phone clock up to 2 minutes fast", () => {
    expect(checkTapTime("2026-11-12T11:01:30Z", now)).toHaveProperty("at");
  });
  it("refuses a time in the future, a very old tap and nonsense", () => {
    expect(checkTapTime("2026-11-12T11:10:00Z", now)).toEqual({ problem: "future" });
    expect(checkTapTime("2026-11-10T11:00:00Z", now)).toEqual({ problem: "too-old" });
    expect(checkTapTime("not a time", now)).toEqual({ problem: "bad-time" });
  });
});

describe("checkLaterTime", () => {
  const checkIn = Date.parse("2026-11-12T06:00:00Z");
  it("accepts a typed time between check-in and now", () => {
    expect(checkLaterTime("2026-11-12T09:30:00Z", now, checkIn)).toHaveProperty("at");
  });
  it("refuses a typed time before check-in or in the future", () => {
    expect(checkLaterTime("2026-11-12T05:59:00Z", now, checkIn)).toEqual({ problem: "before-check-in" });
    expect(checkLaterTime("2026-11-12T12:00:00Z", now, checkIn)).toEqual({ problem: "future" });
  });
});
