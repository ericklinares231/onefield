import { describe, expect, it } from "vitest";
import {
  type BriefingAnswers,
  briefingChanges,
  briefingFlags,
  checkBriefingAnswers,
  checkConfirmations,
} from "@/lib/checks/briefing";

// The Test job B day: full containment, three-stage decon, 1 machine to the
// exterior, half-mask respirators and full-body suits, no personal samples.
const day1: BriefingAnswers = {
  supervisorName: "Supervisor One",
  containment: "full",
  decon: "three_stage",
  deconOther: null,
  negativeAirCount: 1,
  exhaust: "exterior",
  exhaustOther: null,
  respirator: "half_mask_hepa",
  fullBodySuits: true,
  personalSamplesRequested: false,
};

describe("checkBriefingAnswers", () => {
  it("accepts a complete briefing", () => {
    expect(checkBriefingAnswers(day1)).toEqual({ ok: true, answers: day1 });
  });
  it("never defaults a missing negative air count", () => {
    const r = checkBriefingAnswers({ ...day1, negativeAirCount: null });
    expect(r.ok).toBe(false);
  });
  it("needs where the machines exhaust, and words when it's 'other'", () => {
    expect(checkBriefingAnswers({ ...day1, exhaust: null }).ok).toBe(false);
    expect(checkBriefingAnswers({ ...day1, exhaust: "other", exhaustOther: "  " }).ok).toBe(false);
  });
  it("needs the supervisor's name", () => {
    expect(checkBriefingAnswers({ ...day1, supervisorName: " " }).ok).toBe(false);
  });
  it("clears decon and negative air answers when there's no containment", () => {
    const r = checkBriefingAnswers({ ...day1, containment: "none" });
    expect(r.ok && r.answers.negativeAirCount).toBe(null);
    expect(r.ok && r.answers.decon).toBe(null);
  });
  it("with no machines, doesn't keep an exhaust answer", () => {
    const r = checkBriefingAnswers({ ...day1, negativeAirCount: 0 });
    expect(r.ok && r.answers.exhaust).toBe(null);
  });
});

describe("briefingFlags", () => {
  it("flags full containment with 0 negative air machines", () => {
    expect(briefingFlags({ ...day1, negativeAirCount: 0, exhaust: null })).toHaveLength(1);
    expect(briefingFlags(day1)).toHaveLength(0);
  });
});

describe("carry-over: same or changed", () => {
  const day2 = { ...day1, negativeAirCount: 2 };
  it("finds exactly the changed lines", () => {
    expect(briefingChanges(day1, day2)).toEqual([
      { group: "negativeAir", from: "1 · exhaust to the exterior", to: "2 · exhaust to the exterior" },
    ]);
    expect(briefingChanges(day1, day1)).toEqual([]);
  });
  const allSame = { supervisor: "same", containment: "same", negativeAir: "same", ppe: "same", personalSamples: "same" } as const;
  it("needs every line tapped", () => {
    expect(checkConfirmations(day1, day1, { ...allSame, ppe: undefined }).ok).toBe(false);
    expect(checkConfirmations(day1, day1, allSame).ok).toBe(true);
  });
  it("refuses 'same' on a line that changed, and 'change' on one that didn't", () => {
    expect(checkConfirmations(day1, day2, allSame).ok).toBe(false);
    expect(checkConfirmations(day1, day2, { ...allSame, negativeAir: "changed" }).ok).toBe(true);
    expect(checkConfirmations(day1, day1, { ...allSame, ppe: "changed" }).ok).toBe(false);
  });
});
