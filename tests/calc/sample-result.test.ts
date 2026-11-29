// A visit's results from fiber counts, with real times, flows and counts from
// the pilot firm's Test jobs E and F (field blanks 0/100 on those days).
import { describe, expect, it } from "vitest";
import type { Count } from "@/lib/calc/fcc";
import { clearanceVerdict, type SampleForResult, visitResults } from "@/lib/calc/sample-result";

const EDT = -240;
// Local 18:05 → 19:25 on an EDT day is 22:05Z → 23:25Z.
function sample(id: string, over: Partial<SampleForResult> = {}): SampleForResult {
  return {
    id,
    code: `100326-${id.padStart(2, "0")}`,
    workArea: "Basement",
    purpose: "clearance",
    method: "PCM",
    utcOffsetMinutes: EDT,
    startedAt: "2026-10-03T22:05:00Z",
    stoppedAt: "2026-10-03T23:25:00Z",
    flowPreLpm: 15,
    flowPostLpm: 15,
    ...over,
  };
}
const blank = (id: string) => sample(id, { purpose: "blank", startedAt: null, stoppedAt: null, flowPreLpm: null, flowPostLpm: null });
const c = (fibers: number, fields = 100): Count => ({ fibers, fields });

describe("visit results", () => {
  it("Test job F: 8.5 fibers / 100 fields on 1,200 L (18:05 → 19:25 at 15.0 LPM) ≈ 0.0035, prints <0.01", () => {
    const r = visitResults([sample("1"), blank("2")], new Map([["1", c(8.5)], ["2", c(0)]])).get("1");
    expect(r?.kind).toBe("result");
    if (r?.kind !== "result") return;
    expect(r.fcc).toBeCloseTo(0.003474, 6);
    expect(r.text).toBe("<0.01");
    expect(r.overLimit).toBe(false);
    expect(r.working).toBe("(8.5 ÷ 100 − 0 blank) × 385 ÷ (0.00785 × 1,200 L × 1,000) = 0.0035 f/cc");
  });

  it('a counted field blank with no fibers shows "NFO"', () => {
    const r = visitResults([blank("2")], new Map([["2", c(0)]])).get("2");
    expect(r).toEqual({ kind: "blank", text: "NFO" });
  });

  it("no field blank counted yet: no result, a flag (the blank is never assumed 0)", () => {
    const r = visitResults([sample("1"), blank("2")], new Map([["1", c(8.5)]])).get("1");
    expect(r).toEqual({ kind: "problem", text: "8.5 fibers / 100 fields counted. Count the field blank first (0 of 1 counted)." });
  });

  it("no field blank taken at all: no result, a flag", () => {
    const r = visitResults([sample("1")], new Map([["1", c(8.5)]])).get("1");
    expect(r?.kind).toBe("problem");
    expect(r && "text" in r ? r.text : "").toMatch(/No PCM field blank/);
  });

  it("two blanks: both must be counted; their average is subtracted", () => {
    const samples = [sample("1"), blank("2"), blank("3")];
    expect(visitResults(samples, new Map([["1", c(8.5)], ["2", c(1)]])).get("1")?.kind).toBe("problem");
    const r = visitResults(samples, new Map([["1", c(8.5)], ["2", c(1)], ["3", c(0)]])).get("1");
    expect(r?.kind === "result" && r.working.includes("− 0.005 blank")).toBe(true);
  });

  it("a blank with more fibers than the sample: below the limit, never a negative number printed", () => {
    const r = visitResults([sample("1"), blank("2")], new Map([["1", c(0)], ["2", c(2)]])).get("1");
    expect(r?.kind === "result" && r.text).toBe("<0.01");
  });

  it("a TEM sample, a running sample and an uncounted sample show what's next, no number", () => {
    const samples = [sample("1", { method: "TEM" }), sample("2", { stoppedAt: null, flowPostLpm: null }), sample("3"), blank("4")];
    const r = visitResults(samples, new Map([["4", c(0)]]));
    expect(r.get("1")).toEqual({ kind: "waiting", text: "TEM: the result comes from the lab." });
    expect(r.get("2")?.kind).toBe("waiting");
    expect(r.get("3")).toEqual({ kind: "waiting", text: "Not counted yet." });
  });

  it("a stop after midnight (minutes can't be worked out) is a problem, not a guess", () => {
    const s = sample("1", { startedAt: "2026-10-04T03:30:00Z", stoppedAt: "2026-10-04T04:30:00Z" });
    const r = visitResults([s, blank("2")], new Map([["1", c(8.5)], ["2", c(0)]])).get("1");
    expect(r?.kind).toBe("problem");
  });

  it("a result at or above 0.01 f/cc is over the limit and prints 4 decimals", () => {
    const r = visitResults([sample("1"), blank("2")], new Map([["1", c(30)], ["2", c(0)]])).get("1");
    expect(r?.kind === "result" && r.overLimit).toBe(true);
    expect(r?.kind === "result" && r.text).toBe("0.0123");
  });
});

describe("clearance by work area", () => {
  // Test job E: 12:40 → 14:10 at 13.5 LPM = 1,215 L.
  const e = (id: string) => sample(id, { startedAt: "2026-10-03T16:40:00Z", stoppedAt: "2026-10-03T18:10:00Z", flowPreLpm: 13.5, flowPostLpm: 13.5 });
  const five = ["1", "2", "3", "4", "5"].map(e);

  it("Test job E: five clearance samples all below 0.01 pass", () => {
    const counts = new Map<string, Count>([["1", c(4.5)], ["2", c(7.5)], ["3", c(3.5)], ["4", c(5.5)], ["5", c(2.5)], ["9", c(0)]]);
    const results = visitResults([...five, blank("9")], counts);
    expect(clearanceVerdict(five, results)).toEqual({ kind: "passes", samples: 5 });
  });

  it("one sample over the limit fails it, even before the others are counted", () => {
    const results = visitResults([...five, blank("9")], new Map([["1", c(40)], ["9", c(0)]]));
    expect(clearanceVerdict(five, results)).toEqual({ kind: "fails", over: ["100326-01"] });
  });

  it("not all counted: waiting, with how many have a result", () => {
    const results = visitResults([...five, blank("9")], new Map([["1", c(4.5)], ["9", c(0)]]));
    expect(clearanceVerdict(five, results)).toEqual({ kind: "waiting", text: "1 of 5 clearance samples have a result." });
  });
});
