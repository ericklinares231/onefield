import { describe, expect, it } from "vitest";
import { averageFlow, sampleVolumeLitres } from "@/lib/calc/volume";

describe("sampleVolumeLitres", () => {
  // Pilot firm sample report (Test job B).
  it("86 minutes at 15.0 LPM is 1,290 L", () => {
    expect(sampleVolumeLitres(86, 15)).toBe(1290);
  });
  it("85 minutes at 15.0 LPM is 1,275 L", () => {
    expect(sampleVolumeLitres(85, 15)).toBe(1275);
  });

  // Test job A field records.
  it("280 minutes at 5.5 LPM is 1,540 L and 180 minutes is 990 L", () => {
    expect(sampleVolumeLitres(280, 5.5)).toBe(1540);
    expect(sampleVolumeLitres(180, 5.5)).toBe(990);
  });
  it("470 minutes at an average of 3.5 LPM is 1,645 L", () => {
    expect(sampleVolumeLitres(470, averageFlow(4, 3))).toBe(1645);
  });

  // AI drafting example.
  it("470 minutes at 2.5 LPM is 1,175 L", () => {
    expect(sampleVolumeLitres(470, 2.5)).toBe(1175);
  });

  it("refuses missing or impossible values instead of using 0", () => {
    expect(() => sampleVolumeLitres(0, 5.5)).toThrow();
    expect(() => sampleVolumeLitres(280, 0)).toThrow();
    expect(() => sampleVolumeLitres(280, Number.NaN)).toThrow();
  });
});

describe("averageFlow", () => {
  it("averages pre and post flow", () => {
    expect(averageFlow(4, 3)).toBe(3.5);
    expect(averageFlow(5.5, 5.5)).toBe(5.5);
  });
});
