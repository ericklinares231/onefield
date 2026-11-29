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

  // Test job B: environmental samples during abatement.
  it("60 minutes at 12.0 LPM is 720 L", () => {
    expect(sampleVolumeLitres(60, 12)).toBe(720);
  });

  // Test job F: background, area and clearance samples on one visit.
  it("36 min at 10.0 is 360 L; 120 min is 1,200 L; 119 min is 1,190 L; 80 min at 15.0 is 1,200 L", () => {
    expect(sampleVolumeLitres(36, 10)).toBe(360);
    expect(sampleVolumeLitres(120, 10)).toBe(1200);
    expect(sampleVolumeLitres(119, 10)).toBe(1190);
    expect(sampleVolumeLitres(80, 15)).toBe(1200);
  });

  // Test jobs D and E (clearances at 13.5 LPM).
  it("95 minutes at 13.5 LPM is 1,282.5 L (the sheet rounded it to 1,283); 93 minutes is 1,255.5 L", () => {
    expect(sampleVolumeLitres(95, 13.5)).toBe(1282.5);
    expect(sampleVolumeLitres(93, 13.5)).toBe(1255.5);
  });
  it("90 minutes at 13.5 LPM is 1,215 L", () => {
    expect(sampleVolumeLitres(90, 13.5)).toBe(1215);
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
  // AI drafting example (pre 4.0, post 3.0; the 25% drop is also flagged, see flow-drift).
  it("averages pre and post flow", () => {
    expect(averageFlow(4, 3)).toBe(3.5);
    expect(averageFlow(5.5, 5.5)).toBe(5.5);
  });
});
