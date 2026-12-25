// Sampling minimums, with the pilot firm's IH's defaults (Nov 28, 2026) and the
// required cases from CLAUDE.md.
import { describe, expect, it } from "vitest";
import {
  activitiesText,
  areaMinimums,
  changeInEffect,
  clearanceMinimum,
  type MinimumChange,
  type Minimums,
  type MinimumsVersion,
  minimumsInEffect,
  needFor,
  readMinimum,
  readMinimums,
  type SamplePurpose,
} from "@/lib/checks/minimums";
import { excursionLines, NO_MINIMUMS_TEXT, shortfalls, visitMinimums, visitShortfallLines } from "@/lib/checks/visit-minimums";

const PILOT: Minimums = { prepBackground: 2, abatementArea: 2, clearanceUnder1500: 2, clearanceUnder5000: 3, clearance5000Up: 4, excursionPerPersonal: 1 };
const VISIT = { id: "v2", checkedInAt: "2026-12-02T13:00:00Z", checkedOutAt: null };
const AREA = "Basement";
const s = (purpose: SamplePurpose, workArea = AREA) => ({ workArea, purpose });
const ctx = (over: Partial<Parameters<typeof areaMinimums>[0]>) => ({
  activities: { prep: false, abatement: false, clearance: false },
  samples: [],
  minimums: PILOT,
  squareFeet: null,
  changes: [],
  visit: VISIT,
  workArea: AREA,
  ...over,
});

describe("the pilot firm's minimums (CLAUDE.md required cases)", () => {
  it("a prep-work day with 1 background sample is flagged; with 2 it passes", () => {
    const prep = { prep: true, abatement: false, clearance: false };
    expect(areaMinimums(ctx({ activities: prep, samples: [s("background")] }))[0]).toMatchObject({ met: false, have: 1 });
    expect(areaMinimums(ctx({ activities: prep, samples: [s("background"), s("background")] }))[0].met).toBe(true);
  });

  it("an abatement day with 1 outside-containment area sample is flagged; with 2 it passes", () => {
    const abatement = { prep: false, abatement: true, clearance: false };
    const one = areaMinimums(ctx({ activities: abatement, samples: [s("area"), s("inside"), s("background")] }))[0];
    expect(one.met).toBe(false);
    expect(one.text).toBe("Area samples outside the containment (abatement): 1 of 2 (firm minimum)");
    expect(areaMinimums(ctx({ activities: abatement, samples: [s("area"), s("area")] }))[0].met).toBe(true);
  });

  it("a final clearance with 1 sample is flagged (125 SF needs 2)", () => {
    const line = areaMinimums(ctx({ activities: { prep: false, abatement: false, clearance: true }, samples: [s("clearance")], squareFeet: 125 }))[0];
    expect(line.met).toBe(false);
    expect(line.text).toBe("Final clearance samples: 1 of 2 (125 SF)");
  });

  it("counts are per work area: another area's samples don't count here", () => {
    const line = areaMinimums(ctx({ activities: { prep: false, abatement: true, clearance: false }, samples: [s("area"), s("area", "Unit 2")] }))[0];
    expect(line.have).toBe(1);
  });

  it("clearance with no containment size recorded is flagged, never assumed", () => {
    const line = areaMinimums(ctx({ activities: { prep: false, abatement: false, clearance: true }, samples: [s("clearance"), s("clearance")] }))[0];
    expect(line.met).toBe(false);
    expect(line.text).toMatch(/No containment size recorded/);
  });

  it("clearance samples needed by size: under 1,500 SF 2; under 5,000 SF 3; 5,000 SF and up 4", () => {
    expect([125, 1499, 1500, 4999, 5000, 5200].map((sf) => clearanceMinimum(sf, PILOT))).toEqual([2, 2, 3, 3, 4, 4]);
    expect(() => clearanceMinimum(0, PILOT)).toThrow();
    expect(() => clearanceMinimum(12.5, PILOT)).toThrow();
  });

  it("a day with prep work and abatement checks both; no answer checks nothing", () => {
    expect(areaMinimums(ctx({ activities: { prep: true, abatement: true, clearance: false } })).map((l) => l.rule)).toEqual(["prep_background", "abatement_area"]);
    expect(areaMinimums(ctx({ activities: null }))).toEqual([]);
  });
});

describe("final clearance: one number at any size (the pilot firm's IH, 2026-12-12)", () => {
  const ANY: Minimums = { ...PILOT, clearanceUnder1500: 2, clearanceUnder5000: 2, clearance5000Up: 2 };
  const ctx = (squareFeet: number | null, m: Minimums) => ({ minimums: m, squareFeet, changes: [] as MinimumChange[], visit: { id: "v1", checkedInAt: "2026-12-12T12:00:00Z", checkedOutAt: null }, workArea: "Unit 1" });
  it("2 at any size, with no containment size needed; Test job E's 5,200 SF needs 2", () => {
    expect(needFor("clearance", ctx(null, ANY))).toEqual({ count: 2, why: "firm minimum, any containment size", change: null });
    expect(needFor("clearance", ctx(5200, ANY))).toMatchObject({ count: 2 });
  });
  it("a firm that sets different numbers by size still needs the size", () => {
    expect(needFor("clearance", ctx(null, PILOT))).toMatchObject({ problem: expect.stringContaining("No containment size") });
    expect(needFor("clearance", ctx(5200, PILOT))).toMatchObject({ count: 4 });
  });
});

describe("which firm minimums apply", () => {
  const v = (id: string, savedAt: string, prepBackground: number): MinimumsVersion => ({ ...PILOT, prepBackground, id, savedAt, by: null });
  const versions = [v("a", "2026-11-28T05:00:00Z", 2), v("b", "2026-12-05T15:00:00Z", 3)];

  it("each visit uses the newest version saved before it started, so past days never change", () => {
    expect(minimumsInEffect(versions, "2026-12-02T13:00:00Z")?.id).toBe("a");
    expect(minimumsInEffect(versions, "2026-12-06T13:00:00Z")?.id).toBe("b");
  });

  it("a visit from before any version has none (flagged), never a guessed default", () => {
    expect(minimumsInEffect(versions, "2026-11-01T13:00:00Z")).toBeNull();
    expect(areaMinimums(ctx({ minimums: null, activities: { prep: true, abatement: false, clearance: false } }))[0].met).toBe(false);
  });
});

describe("the IH's changes on site", () => {
  const change = (over: Partial<MinimumChange>): MinimumChange => ({
    id: "c",
    visitId: "v1",
    workArea: AREA,
    rule: "abatement_area",
    minimum: 1,
    appliesTo: "today",
    reason: "Glovebag only",
    savedAt: "2026-12-01T15:00:00Z",
    by: "Tech One",
    ...over,
  });

  it("'today only' applies to its own visit, not the next one", () => {
    const c = change({ appliesTo: "today" });
    expect(changeInEffect([c], { id: "v1", checkedInAt: "2026-12-01T13:00:00Z", checkedOutAt: "2026-12-01T21:00:00Z" }, AREA, "abatement_area")).toBe(c);
    expect(changeInEffect([c], VISIT, AREA, "abatement_area")).toBeNull();
  });

  it("'rest of this job' applies to its visit and every later one, in that work area only", () => {
    const c = change({ appliesTo: "job" });
    expect(changeInEffect([c], { id: "v1", checkedInAt: "2026-12-01T13:00:00Z", checkedOutAt: "2026-12-01T21:00:00Z" }, AREA, "abatement_area")).toBe(c);
    expect(changeInEffect([c], VISIT, AREA, "abatement_area")).toBe(c);
    expect(changeInEffect([c], VISIT, "Unit 2", "abatement_area")).toBeNull();
    expect(changeInEffect([c], { id: "v0", checkedInAt: "2026-11-30T13:00:00Z", checkedOutAt: "2026-11-30T21:00:00Z" }, AREA, "abatement_area")).toBeNull();
  });

  it("'rest of this job' also reaches another tech's visit still open that day (checked in earlier)", () => {
    const c = change({ appliesTo: "job", savedAt: "2026-12-01T15:00:00Z" });
    const otherTech = { id: "v1b", checkedInAt: "2026-12-01T12:00:00Z", checkedOutAt: null };
    expect(changeInEffect([c], otherTech, AREA, "abatement_area")).toBe(c);
    const checkedOutBefore = { id: "v1c", checkedInAt: "2026-12-01T11:00:00Z", checkedOutAt: "2026-12-01T14:00:00Z" };
    expect(changeInEffect([c], checkedOutBefore, AREA, "abatement_area")).toBeNull();
  });

  it("the newest change wins, and the line says who changed it and why", () => {
    const older = change({ id: "c1", appliesTo: "job", minimum: 1, savedAt: "2026-12-01T15:00:00Z" });
    const newer = change({ id: "c2", visitId: "v2", appliesTo: "today", minimum: 3, reason: "Two exhaust points", savedAt: "2026-12-02T14:00:00Z" });
    const line = areaMinimums(ctx({ activities: { prep: false, abatement: true, clearance: false }, samples: [s("area"), s("area")], changes: [older, newer] }))[0];
    expect(line.met).toBe(false);
    expect(line.text).toBe("Area samples outside the containment (abatement): 2 of 3 (set on site to 3 today by Tech One: Two exhaust points)");
  });

  it("a clearance minimum changed on site replaces the one from the size", () => {
    const c = change({ visitId: "v2", rule: "clearance", minimum: 2, savedAt: "2026-12-02T14:00:00Z" });
    const line = areaMinimums(ctx({ activities: { prep: false, abatement: false, clearance: true }, samples: [s("clearance"), s("clearance")], squareFeet: 5200, changes: [c] }))[0];
    expect(line.met).toBe(true);
  });
});

describe("excursion samples per worker with a personal sample", () => {
  const workers = [
    { id: "w1", number: 1, initials: "JE" },
    { id: "w2", number: 2, initials: "AO" },
  ];
  it("a worker with a personal sample and no excursion sample is flagged; with one it passes", () => {
    const lines = excursionLines(
      [
        { purpose: "personal", workerId: "w1" },
        { purpose: "personal", workerId: "w2" },
        { purpose: "excursion", workerId: "w2" },
        { purpose: "area", workerId: null },
      ],
      workers,
      PILOT.excursionPerPersonal,
    );
    expect(lines).toEqual([
      { workerId: "w1", label: "J.E. (worker 1)", have: 0, need: 1, met: false, text: "J.E. (worker 1): excursion samples 0 of 1 (firm minimum)" },
      { workerId: "w2", label: "A.O. (worker 2)", have: 1, need: 1, met: true, text: "A.O. (worker 2): excursion samples 1 of 1 (firm minimum)" },
    ]);
    expect(shortfalls([], lines)).toEqual(["J.E. (worker 1): excursion samples 0 of 1 (firm minimum)"]);
  });

  it("an excursion sample on a worker without a personal sample adds no line", () => {
    expect(excursionLines([{ purpose: "excursion", workerId: "w1" }], workers, 1)).toEqual([]);
  });

  it("no firm minimums in place: flagged, never assumed", () => {
    expect(excursionLines([{ purpose: "personal", workerId: "w1" }], workers, null)[0].met).toBe(false);
  });
});

describe("a visit's minimums and shortfalls", () => {
  it("a work area without today's work answered is listed for check-out; met rules aren't", () => {
    const { areas } = visitMinimums({
      visit: VISIT,
      workAreas: [AREA, "Unit 2"],
      activities: [{ id: "a1", visitId: "v2", workArea: AREA, prep: true, abatement: false, clearance: false, savedAt: "2026-12-02T13:10:00Z" }],
      samples: [s("background"), s("background")],
      versions: [{ ...PILOT, id: "m", savedAt: "2026-11-28T05:00:00Z", by: null }],
      sizes: new Map(),
      changes: [],
    });
    expect(shortfalls(areas)).toEqual(["Unit 2: today's work not answered."]);
  });

  it("the last visit's answer is offered for the next day", () => {
    const { areas } = visitMinimums({
      visit: VISIT,
      workAreas: [AREA],
      activities: [{ id: "a0", visitId: "v1", workArea: AREA, prep: false, abatement: true, clearance: false, savedAt: "2026-12-01T13:10:00Z" }],
      samples: [],
      versions: [],
      sizes: new Map(),
      changes: [],
    });
    expect(areas[0].today).toBeNull();
    expect(areas[0].previous?.abatement).toBe(true);
  });
});

describe("a checked-out visit's shortfalls for the dashboard", () => {
  const base = { visit: { ...VISIT, checkedOutAt: "2026-12-02T20:00:00Z" }, activities: [], samples: [], sizes: new Map<string, number>(), changes: [] };
  const answered = [{ id: "a1", visitId: "v2", workArea: AREA, prep: true, abatement: false, clearance: false, savedAt: "2026-12-02T13:10:00Z" }];

  it("the same lines as check-out", () => {
    const m = visitMinimums({ ...base, workAreas: [AREA], activities: answered, samples: [s("background")], versions: [{ ...PILOT, id: "m", savedAt: "2026-11-28T05:00:00Z", by: null }] });
    expect(visitShortfallLines(m)).toEqual(shortfalls(m.areas, m.workerLines));
    expect(visitShortfallLines(m)).toHaveLength(1);
  });

  it("a visit with nothing to check (no work areas, no samples, e.g. mold) is never listed, even with no firm minimums", () => {
    expect(visitShortfallLines(visitMinimums({ ...base, workAreas: [], versions: [] }))).toEqual([]);
  });

  it("no firm minimums on a visit with a work area: said first, with the area's own lines", () => {
    const lines = visitShortfallLines(visitMinimums({ ...base, workAreas: [AREA], activities: answered, samples: [s("background")], versions: [] }));
    expect(lines[0]).toBe(NO_MINIMUMS_TEXT);
  });
});

describe("typing minimums", () => {
  it("whole numbers 0 to 20", () => {
    expect(readMinimum("2")).toEqual({ ok: true, minimum: 2 });
    for (const bad of ["", "2.5", "-1", "21", "two", "👷"]) expect(readMinimum(bad).ok, bad).toBe(false);
  });

  it("the admin form: every box filled; a clearance needs at least 1; excursion at most 5", () => {
    const typed = { prepBackground: "2", abatementArea: "2", clearanceUnder1500: "2", clearanceUnder5000: "3", clearance5000Up: "4", excursionPerPersonal: "1" };
    expect(readMinimums(typed)).toEqual({ ok: true, minimums: PILOT });
    expect(readMinimums({ ...typed, prepBackground: "" }).ok).toBe(false);
    expect(readMinimums({ ...typed, clearanceUnder1500: "0" }).ok).toBe(false);
    expect(readMinimums({ ...typed, excursionPerPersonal: "6" }).ok).toBe(false);
  });

  it("today's work in words", () => {
    expect(activitiesText({ prep: true, abatement: true, clearance: false })).toBe("Prep work and abatement");
    expect(activitiesText({ prep: true, abatement: true, clearance: true })).toBe("Prep work, abatement and final clearance");
  });
});
