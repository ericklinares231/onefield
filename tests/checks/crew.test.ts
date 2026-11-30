import { describe, expect, it } from "vitest";
import { crewText, readWorkerCount } from "@/lib/checks/crew";

describe("number of workers", () => {
  it("a whole number from 1 to 200", () => {
    expect(readWorkerCount("4")).toEqual({ ok: true, workers: 4 });
    expect(readWorkerCount(" 12 ")).toEqual({ ok: true, workers: 12 });
    expect(readWorkerCount("200")).toEqual({ ok: true, workers: 200 });
  });
  it("refuses blank, 0, decimals, words, too many; never a default", () => {
    for (const t of ["", "  ", "0", "4.5", "four", "-3", "201", "1,000", "4 workers", undefined, null, 4]) {
      expect(readWorkerCount(t).ok).toBe(false);
    }
  });
});

describe("crew text", () => {
  it("licensed or not, with the count", () => {
    expect(crewText({ licensed: true, workers: 1 })).toBe("Crew of 1 worker, licensed.");
    expect(crewText({ licensed: false, workers: 6 })).toBe("Crew of 6 workers: not licensed.");
  });
  it("says nothing for inspections saved before the crew was asked", () => {
    expect(crewText(null)).toBeNull();
  });
});
