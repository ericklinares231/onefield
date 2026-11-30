import { describe, expect, it } from "vitest";
import { clearanceTable, type SheetSample } from "@/lib/calc/clearance-table";

const minimums = { clearanceUnder1500: 2, clearanceUnder5000: 3, clearance5000Up: 4 };
const fc = (id: string, p: Partial<SheetSample> = {}): SheetSample => ({
  id, type: "FC", location: "Center", preLpm: 13.5, postLpm: 13.5, start: "12:40", stop: "14:10", fibers: 2, fields: 100, ...p,
});
const fb = (id: string, fibers = 0): SheetSample => ({ id, type: "FB", location: "Field blank", fibers, fields: 100 });

describe("final clearance table (the final-clearance skill)", () => {
  it("Test job D: 11:00 to 12:35 is 95 min, 1,282.5 L at 13.5 LPM; 2.5/100 is about 0.0010 f/cc; the sheet's 1,283 isn't used", () => {
    const t = clearanceTable({
      squareFeet: 600, flowDriftLimit: 0.05, minimums,
      samples: [fc("01", { start: "11:00", stop: "12:35", fibers: 2.5, typedVolume: 1283 }), fc("02"), fb("03"), fb("04")],
    });
    expect(t.rows[0]).toMatchObject({ minutes: 95, litres: 1282.5, result: "<0.01" });
    expect(t.rows[0].fcc).toBeCloseTo(0.001, 4);
    expect(t.rows[2].result).toBe("NFO");
    expect(t.passes).toBe(true);
    expect(t.flags).toEqual([]);
  });

  it("Test job E: five samples on 5,200 SF pass (needs 4); with three it's flagged and no letter", () => {
    const five = ["1", "2", "3", "4", "5"].map((i) => fc(i));
    expect(clearanceTable({ squareFeet: 5200, flowDriftLimit: 0.05, minimums, samples: [...five, fb("6")] })).toMatchObject({ passes: true, need: 4, have: 5 });
    expect(five[0] && clearanceTable({ squareFeet: 5200, flowDriftLimit: 0.05, minimums, samples: [...five, fb("6")] }).rows[0]).toMatchObject({ minutes: 90, litres: 1215 });
    const three = clearanceTable({ squareFeet: 5200, flowDriftLimit: 0.05, minimums, samples: [...five.slice(0, 3), fb("6")] });
    expect(three.passes).toBe(false);
    expect(three.flags).toContainEqual({ level: "stop", text: "3 final clearance samples; a 5200 SF containment needs 4." });
  });

  it("a sample at or over 0.01 f/cc fails the clearance", () => {
    const t = clearanceTable({ squareFeet: 125, flowDriftLimit: 0.05, minimums, samples: [fc("1"), fc("2", { fibers: 40 }), fb("3")] });
    expect(t.passes).toBe(false);
    expect(t.flags.some((f) => f.level === "stop" && f.text.startsWith("2:"))).toBe(true);
  });

  it("no field blank: no result, never assumed 0", () => {
    const t = clearanceTable({ squareFeet: 125, flowDriftLimit: 0.05, minimums, samples: [fc("1"), fc("2")] });
    expect(t.passes).toBe(false);
    expect(t.rows[0].result).toBe("no blank");
  });

  it("the same sample ID twice is stopped (Test job B's 100326-03)", () => {
    const t = clearanceTable({ squareFeet: 125, flowDriftLimit: 0.05, minimums, samples: [fc("100326-03"), fc("100326-03"), fb("x")] });
    expect(t.flags).toContainEqual({ level: "stop", text: "Sample ID 100326-03 is used twice." });
    expect(t.passes).toBe(false);
  });

  it("Test job B: typed 80 minutes for 11:10 to 12:36 is flagged (it's 86); a 25% flow drop is flagged", () => {
    const t = clearanceTable({
      squareFeet: 125, flowDriftLimit: 0.05, minimums,
      samples: [fc("1", { start: "11:10", stop: "12:36", preLpm: 15, postLpm: 15, typedMinutes: 80 }), fc("2", { preLpm: 4, postLpm: 3 }), fb("3")],
    });
    expect(t.rows[0]).toMatchObject({ minutes: 86, litres: 1290 });
    expect(t.flags).toContainEqual({ level: "review", text: "1: the sheet says 80 minutes; 11:10 to 12:36 is 86." });
    expect(t.flags.some((f) => f.text.startsWith("2: flow changed 25.0%"))).toBe(true);
    expect(t.passes).toBe(true); // review flags don't stop the letter; the reviewer decides
  });

  it("a missing time or flow is stopped, never guessed", () => {
    const t = clearanceTable({ squareFeet: 125, flowDriftLimit: 0.05, minimums, samples: [fc("1", { stop: undefined }), fc("2"), fb("3")] });
    expect(t.rows[0].result).toBe("missing data");
    expect(t.passes).toBe(false);
  });
});
