// A visit's results from fiber counts, with real times, flows and counts from
// the pilot firm's Test jobs E and F (field blanks 0/100 on those days).
import { describe, expect, it } from "vitest";
import type { Count } from "@/lib/calc/fcc";
import { clearanceVerdict, type SampleForResult, visitResults } from "@/lib/calc/sample-result";
import { type Minimums, needFor } from "@/lib/checks/minimums";

// The pilot firm's IH's defaults (Nov 28, 2026).
const PILOT: Minimums = { prepBackground: 2, abatementArea: 2, clearanceUnder1500: 2, clearanceUnder5000: 3, clearance5000Up: 4, excursionPerPersonal: 1 };
const sized = (squareFeet: number | null) =>
  needFor("clearance", { minimums: PILOT, squareFeet, changes: [], visit: { id: "v", checkedInAt: "2026-10-03T13:00:00Z", checkedOutAt: null }, workArea: "Basement" });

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
  // Test job E: 12:40 → 14:10 at 13.5 LPM = 1,215 L; 5,200 SF containment.
  const e = (id: string, over: Partial<SampleForResult> = {}) =>
    sample(id, { startedAt: "2026-10-03T16:40:00Z", stoppedAt: "2026-10-03T18:10:00Z", flowPreLpm: 13.5, flowPostLpm: 13.5, ...over });
  const five = ["1", "2", "3", "4", "5"].map((id) => e(id));
  const eCounts = () => new Map<string, Count>([["1", c(4.5)], ["2", c(7.5)], ["3", c(3.5)], ["4", c(5.5)], ["5", c(2.5)], ["9", c(0)]]);

  it("Test job E: five clearance samples on 5,200 SF (4 needed), all below 0.01, pass", () => {
    const results = visitResults([...five, blank("9")], eCounts());
    expect(clearanceVerdict(five, results, sized(5200))).toEqual({ kind: "passes", samples: 5, minimum: 4 });
  });

  it("Test job E with only 3 samples on 5,200 SF is flagged, even with every result below 0.01", () => {
    const three = five.slice(0, 3);
    const results = visitResults([...three, blank("9")], eCounts());
    expect(clearanceVerdict(three, results, sized(5200))).toEqual({ kind: "flag", text: "3 clearance samples taken; 4 needed (5,200 SF)." });
  });

  it("Test job F: two clearance samples on 125 SF meet the minimum; one is flagged", () => {
    const two = [sample("1"), sample("2")];
    const results = visitResults([...two, blank("9")], new Map([["1", c(8.5)], ["2", c(8.5)], ["9", c(0)]]));
    expect(clearanceVerdict(two, results, sized(125)).kind).toBe("passes");
    expect(clearanceVerdict(two.slice(0, 1), results, sized(125))).toEqual({ kind: "flag", text: "1 clearance sample taken; 2 needed (125 SF)." });
  });

  it("no containment size recorded: flagged, never assumed", () => {
    const results = visitResults([...five, blank("9")], eCounts());
    expect(clearanceVerdict(five, results, sized(null)).kind).toBe("flag");
  });

  it("one sample over the limit fails it, even before the others are counted", () => {
    const results = visitResults([...five, blank("9")], new Map([["1", c(40)], ["9", c(0)]]));
    expect(clearanceVerdict(five, results, sized(5200))).toEqual({ kind: "fails", over: ["100326-01"] });
  });

  it("not all counted: waiting, with how many have a result", () => {
    const results = visitResults([...five, blank("9")], new Map([["1", c(4.5)], ["9", c(0)]]));
    expect(clearanceVerdict(five, results, sized(5200))).toEqual({ kind: "waiting", text: "1 of 5 PCM clearance samples counted; 4 needed (5,200 SF)." });
  });

  it("all counted but the field blank isn't: a flag naming why, not 'waiting'", () => {
    const counts = eCounts();
    counts.delete("9");
    const results = visitResults([...five, blank("9")], counts);
    expect(clearanceVerdict(five, results, sized(5200))).toEqual({ kind: "flag", text: "5 of 5 clearance samples have no result: see the flag on each." });
  });

  it("a TEM clearance sample: PCM results shown as below, the TEM result awaited from the lab", () => {
    const withTem = [...five, e("6", { method: "TEM" })];
    const results = visitResults([...withTem, blank("9")], eCounts());
    expect(clearanceVerdict(withTem, results, sized(5200))).toEqual({ kind: "waiting", text: "PCM results below 0.01 f/cc; 1 TEM sample's result comes from the lab." });
  });
});

describe("results that need care", () => {
  it("fewer fibers than the blank: '<0.01', no negative number in the working, flagged", () => {
    const r = visitResults([sample("1"), blank("2")], new Map([["1", c(2)], ["2", c(5)]])).get("1");
    expect(r?.kind).toBe("result");
    if (r?.kind !== "result") return;
    expect(r.text).toBe("<0.01");
    expect(r.belowBlank).toBe(true);
    expect(r.working).not.toMatch(/-/);
    expect(r.working).toMatch(/below the field blank/);
  });

  it("0 fibers on a clean blank (Test job F, 0/100): 0 f/cc, '<0.01', not flagged against the blank", () => {
    const r = visitResults([sample("1"), blank("2")], new Map([["1", c(0)], ["2", c(0)]])).get("1");
    expect(r?.kind).toBe("result");
    if (r?.kind !== "result") return;
    expect(r.belowBlank).toBe(false);
    expect(r.text).toBe("<0.01");
    expect(r.working).toMatch(/= 0\.0000 f\/cc$/);
  });

  it("equal to the blank but written differently (3/200 against 1.5/100): not flagged", () => {
    const r = visitResults([sample("1"), blank("2")], new Map([["1", c(3, 200)], ["2", c(1.5, 100)]])).get("1");
    expect(r?.kind === "result" && r.belowBlank).toBe(false);
  });

  it("the same count as a blank that has fibers: 0 f/cc, not flagged", () => {
    const r = visitResults([sample("1"), blank("2")], new Map([["1", c(2)], ["2", c(2)]])).get("1");
    expect(r?.kind === "result" && r.belowBlank).toBe(false);
  });

  it("personal and excursion samples aren't flagged against the 0.01 re-occupancy level", () => {
    const samples = [sample("1", { purpose: "personal" }), sample("2", { purpose: "excursion" }), sample("3", { purpose: "area" }), blank("9")];
    const r = visitResults(samples, new Map([["1", c(30)], ["2", c(30)], ["3", c(30)], ["9", c(0)]]));
    expect(r.get("1")?.kind === "result" && r.get("1")).toMatchObject({ overLimit: false });
    expect(r.get("2")?.kind === "result" && r.get("2")).toMatchObject({ overLimit: false });
    expect(r.get("3")?.kind === "result" && r.get("3")).toMatchObject({ overLimit: true });
  });
});
