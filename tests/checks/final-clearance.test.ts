import { describe, expect, it } from "vitest";
import { finalClearance, type SheetSample } from "@/lib/checks/final-clearance";

const minimums = { clearanceUnder1500: 2, clearanceUnder5000: 3, clearance5000Up: 4 };
const fc = (id: string, p: Partial<SheetSample> = {}): SheetSample => ({
  id, type: "FC", location: "Center", preLpm: 13.5, postLpm: 13.5, start: "12:40", stop: "14:10", fibers: 2, fields: 100, ...p,
});
const fb = (id: string, fibers = 0): SheetSample => ({ id, type: "FB", location: "Field blank", fibers, fields: 100 });
const run = (samples: SheetSample[], squareFeet = 125) => finalClearance({ samples, squareFeet, minimums });
const stops = (t: ReturnType<typeof run>) => t.flags.filter((f) => f.level === "stop").map((f) => f.text);

describe("final clearance from a data sheet (the final-clearance skill)", () => {
  it("Test job D: 11:00 to 12:35 is 95 min, 1,282.5 L at 13.5 LPM; 2.5/100 prints <0.01; the sheet's 1,283 isn't flagged or used", () => {
    const t = run([fc("01", { start: "11:00", stop: "12:35", fibers: 2.5, typedMinutes: 95, typedVolume: 1283 }), fc("02"), fb("03"), fb("04")], 600);
    expect(t.rows[0]).toMatchObject({ minutes: 95, litres: 1282.5, result: "<0.01" });
    expect(t.rows[2].result).toBe("NFO");
    expect(t).toMatchObject({ passes: true, need: 2, have: 2, flags: [] });
  });

  it("Test job E: 12:40 to 14:10 is 90 min, 1,215 L; five samples on 5,200 SF pass; with three it's stopped", () => {
    const five = ["1", "2", "3", "4", "5"].map((i) => fc(i));
    const t = run([...five, fb("6")], 5200);
    expect(t).toMatchObject({ passes: true, need: 4, have: 5 });
    expect(t.rows[0]).toMatchObject({ minutes: 90, litres: 1215 });
    const three = run([...five.slice(0, 3), fb("6")], 5200);
    expect(three.passes).toBe(false);
    expect(stops(three).join(" ")).toContain("3 clearance samples taken; 4 needed");
  });

  it("clearance samples with 0 fibers on a clean blank pass (0/100 is a clean result, not 'fewer than the blank')", () => {
    const t = run([fc("1", { fibers: 0 }), fc("2", { fibers: 0 }), fb("3")]);
    expect(t).toMatchObject({ passes: true, flags: [] });
    expect(t.rows[0].result).toBe("<0.01");
  });

  it("a sample at or over 0.01 f/cc fails", () => {
    const t = run([fc("1"), fc("2", { fibers: 40 }), fb("3")]);
    expect(t.passes).toBe(false);
    expect(stops(t).some((s) => s.startsWith("2:"))).toBe(true);
  });

  it("a blank with more fibers than the samples never passes (no negative f/cc as <0.01)", () => {
    const t = run([fc("1", { fibers: 2 }), fc("2", { fibers: 1 }), fb("3", 9)]);
    expect(t.passes).toBe(false);
    expect(stops(t).some((s) => s.includes("may be contaminated"))).toBe(true);
    expect(t.flags.some((f) => f.level === "review" && f.text.startsWith("Field blank 3 has 9 fibers"))).toBe(true);
  });

  it("no field blank: no result, never assumed 0", () => {
    const t = run([fc("1"), fc("2")]);
    expect(t.passes).toBe(false);
    expect(stops(t)).toContain("No field blank was counted, so no result can be worked out.");
  });

  it("the same sample ID twice is stopped, even with a stray space or case (Test job B's 100326-03)", () => {
    const t = run([fc("100326-03"), fc("100326-03 "), fb("x")]);
    expect(stops(t)).toContain("Sample ID 100326-03 is used twice.");
    expect(t.passes).toBe(false);
  });

  it("Test job B: typed 80 minutes for 11:10 to 12:36 is flagged (it's 86, 1,290 L at 15.0); a 25% flow drop is flagged", () => {
    const t = run([fc("1", { start: "11:10", stop: "12:36", preLpm: 15, postLpm: 15, typedMinutes: 80 }), fc("2", { preLpm: 4, postLpm: 3 }), fb("3")]);
    expect(t.rows[0]).toMatchObject({ minutes: 86, litres: 1290 });
    expect(t.flags).toContainEqual({ level: "review", text: "1: the sheet says 80 minutes; 11:10 to 12:36 is 86." });
    expect(t.flags.some((f) => f.level === "review" && f.text.startsWith("2: Flow changed 25%"))).toBe(true);
  });

  it("a missing time or flow is stopped, never guessed (one flow written is not used for both)", () => {
    const t = run([fc("1", { postLpm: undefined }), fc("2"), fb("3")]);
    expect(t.passes).toBe(false);
    expect(stops(t).some((s) => s.startsWith("1: a start or stop time, or the pre or post flow"))).toBe(true);
  });

  it("a typed total left empty (null) is not compared", () => {
    expect(run([fc("1", { typedMinutes: null, typedVolume: null }), fc("2"), fb("3")]).flags).toEqual([]);
  });

  it("a sample that isn't FC or FB is left out and stops the letter", () => {
    const t = run([fc("1"), fc("2"), { ...fc("3"), type: "BG" }, fb("4")]);
    expect(t.rows.map((r) => r.id)).toEqual(["1", "2", "4"]);
    expect(t.passes).toBe(false);
  });
});
