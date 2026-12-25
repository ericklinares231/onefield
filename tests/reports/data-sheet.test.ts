import { describe, expect, it } from "vitest";
import type { Count } from "@/lib/calc/fcc";
import type { AirSample } from "@/lib/db/samples";
import { buildDataSheet, DATA_SHEET_COLUMNS } from "@/lib/reports/data-sheet";

// Test job F's real data sheet (Oct 29, 2026, MD, EDT), invented places kept short.
const EDT = -240;
const t = (hhmm: string) => `2026-10-29T${String(Number(hhmm.slice(0, 2)) + 4).padStart(2, "0")}:${hhmm.slice(3)}:00.000Z`;
const s = (code: string, over: Partial<AirSample>): AirSample => ({
  id: code,
  code,
  workArea: "Closet",
  sampleType: "AB",
  purpose: "area",
  method: "PCM",
  location: "Place",
  utcOffsetMinutes: EDT,
  flowPreLpm: 10,
  calibratedAt: t("15:00"),
  startedAt: null,
  startEnteredLater: false,
  startReason: null,
  stoppedAt: null,
  flowPostLpm: 10,
  stopEnteredLater: false,
  stopReason: null,
  workerId: null,
  ...over,
});
const blank = (code: string) => s(code, { sampleType: "FB", purpose: "blank", location: "Field blank", flowPreLpm: null, flowPostLpm: null });
const F = [
  blank("102926-01"),
  blank("102926-02"),
  s("102926-03", { sampleType: "BG", purpose: "background", location: "Center of closet", startedAt: t("15:05"), stoppedAt: t("15:41") }),
  s("102926-04", { location: "West of decon", startedAt: t("15:50"), stoppedAt: t("17:50") }),
  s("102926-05", { location: "Bottom of stairwell", startedAt: t("15:52"), stoppedAt: t("17:51") }),
  s("102926-06", { sampleType: "FC", purpose: "clearance", location: "West of decon", flowPreLpm: 15, flowPostLpm: 15, startedAt: t("18:05"), stoppedAt: t("19:25") }),
  s("102926-07", { sampleType: "FC", purpose: "clearance", location: "East of decon", flowPreLpm: 15, flowPostLpm: 15, startedAt: t("18:05"), stoppedAt: t("19:25") }),
];
const counts = new Map<string, Count>([
  ["102926-01", { fibers: 0, fields: 100 }],
  ["102926-02", { fibers: 0, fields: 100 }],
  ["102926-03", { fibers: 1.5, fields: 100 }],
  ["102926-04", { fibers: 8.5, fields: 100 }],
  ["102926-05", { fibers: 0, fields: 100 }],
  ["102926-06", { fibers: 1.5, fields: 100 }],
  ["102926-07", { fibers: 2, fields: 100 }],
]);
const header: [string, string][] = [["Date", "Thursday October 29, 2026"]];
const types = [
  { code: "FB", label: "Field Blank" },
  { code: "BG", label: "Background" },
  { code: "AB", label: "Ambient or outside air" },
  { code: "FC", label: "Final Clearance" },
  { code: "EX", label: "Excursion" },
];

describe("the data sheet as it prints (Test job F)", () => {
  const sheet = buildDataSheet({ header, samples: F, counts, sampleTypes: types });

  it("the firm's columns, title and key", () => {
    expect(sheet.title).toBe("Asbestos Monitoring Data Sheet");
    expect(DATA_SHEET_COLUMNS).toHaveLength(10);
    // Only the types used on this sheet, with the firm's labels.
    expect(sheet.key).toEqual([["FB", "Field Blank"], ["BG", "Background"], ["AB", "Ambient or outside air"], ["FC", "Final Clearance"]]);
  });

  it("every number worked out from the taps and counts, matching F's sheet", () => {
    expect(sheet.rows).toEqual([
      ["102926-01", "Field blank", "FB", "N/A", "N/A", "N/A", "N/A", "N/A", "0/100", "NFO"],
      ["102926-02", "Field blank", "FB", "N/A", "N/A", "N/A", "N/A", "N/A", "0/100", "NFO"],
      ["102926-03", "Center of closet", "BG", "10.0 / 10.0", "15:05", "15:41", "36", "360", "1.5/100", "<0.01"],
      ["102926-04", "West of decon", "AB", "10.0 / 10.0", "15:50", "17:50", "120", "1,200", "8.5/100", "<0.01"],
      ["102926-05", "Bottom of stairwell", "AB", "10.0 / 10.0", "15:52", "17:51", "119", "1,190", "0/100", "<0.01"],
      ["102926-06", "West of decon", "FC", "15.0 / 15.0", "18:05", "19:25", "80", "1,200", "1.5/100", "<0.01"],
      ["102926-07", "East of decon", "FC", "15.0 / 15.0", "18:05", "19:25", "80", "1,200", "2/100", "<0.01"],
    ]);
    expect(sheet.comments).toEqual([]);
  });

  it("a sample not counted yet says so", () => {
    const c = new Map(counts);
    c.delete("102926-07");
    const row = buildDataSheet({ header, samples: F, counts: c, sampleTypes: types }).rows.at(-1)!;
    expect(row.slice(8)).toEqual(["Not counted yet", "Not counted yet"]);
  });

  it("both flows print, so a pump that dropped shows; the drift goes under COMMENTS", () => {
    const dropped = [...F.slice(0, 2), s("102926-03", { startedAt: t("15:05"), stoppedAt: t("15:41"), flowPreLpm: 4, flowPostLpm: 3 })];
    const sheet2 = buildDataSheet({ header, samples: dropped, counts, sampleTypes: types });
    expect(sheet2.rows[2][3]).toBe("4.0 / 3.0");
    expect(sheet2.comments).toEqual([expect.stringMatching(/^102926-03: Flow changed 25%/)]);
  });

  it("no field blank counted: results aren't worked out, and COMMENTS says why once", () => {
    const c = new Map(counts);
    c.delete("102926-01");
    const sheet2 = buildDataSheet({ header, samples: F, counts: c, sampleTypes: types });
    expect(sheet2.rows[2][9]).toBe("Not worked out");
    expect(sheet2.comments).toEqual([expect.stringMatching(/^Results not worked out: .*field blank/)]);
  });

  it("fewer fibers than the blank never prints a clean <0.01", () => {
    const c = new Map(counts);
    c.set("102926-01", { fibers: 5, fields: 100 });
    c.set("102926-02", { fibers: 5, fields: 100 });
    c.set("102926-06", { fibers: 1, fields: 100 });
    const sheet2 = buildDataSheet({ header, samples: F, counts: c, sampleTypes: types });
    expect(sheet2.rows[5][9]).toBe("Not worked out");
    expect(sheet2.comments).toContain("102926-06: fewer fibers per field than the field blank: check the counts.");
  });

  it("a result at or above 0.01 f/cc prints its number and is called out", () => {
    const c = new Map(counts);
    c.set("102926-06", { fibers: 60, fields: 100 });
    const sheet2 = buildDataSheet({ header, samples: F, counts: c, sampleTypes: types });
    expect(sheet2.rows[5][9]).toMatch(/^0\.0\d+$/);
    expect(sheet2.comments).toEqual([expect.stringMatching(/^102926-06: 0\.0\d+ f\/cc: not below 0\.01 f\/cc\.$/)]);
  });

  it("counted but the pump never stopped: not 'Not counted yet', and the missing stop is said", () => {
    const open = [s("102926-03", { startedAt: t("15:05"), stoppedAt: null })];
    const sheet2 = buildDataSheet({ header, samples: open, counts, sampleTypes: types });
    expect(sheet2.rows[0].slice(4)).toEqual(["15:05", "Not recorded", "Not worked out", "Not worked out", "1.5/100", "Not worked out"]);
    expect(sheet2.comments).toContain("102926-03: stop not recorded.");
  });

  it("a missing flow: the tapped times and minutes still print, the other flow is kept, COMMENTS says which", () => {
    const noPost = [s("102926-03", { startedAt: t("15:05"), stoppedAt: t("15:41"), flowPostLpm: null }), s("102926-04", { startedAt: t("15:50"), stoppedAt: t("17:50"), flowPreLpm: null, flowPostLpm: 9.5 })];
    const sheet2 = buildDataSheet({ header, samples: noPost, counts, sampleTypes: types });
    expect(sheet2.rows[0].slice(3, 8)).toEqual(["10.0 / Not recorded", "15:05", "15:41", "36", "Not worked out"]);
    expect(sheet2.rows[1][3]).toBe("Not recorded / 9.5");
    expect(sheet2.comments).toEqual(expect.arrayContaining(["102926-03: flow after sampling not recorded.", "102926-04: flow before sampling not recorded."]));
  });

  it("times entered later are said under COMMENTS", () => {
    const late = [s("102926-03", { startedAt: t("15:05"), stoppedAt: t("15:41"), startEnteredLater: true, startReason: "Forgot to tap" })];
    expect(buildDataSheet({ header, samples: late, counts, sampleTypes: types }).comments).toContain("102926-03: start time entered later (Forgot to tap).");
  });

  it("a type no longer in the firm's list still gets a key line", () => {
    const sheet2 = buildDataSheet({ header, samples: [s("x", { sampleType: "IWA" })], counts, sampleTypes: types });
    expect(sheet2.key).toEqual([["IWA", "Not in the firm's list of sample types"]]);
  });

  it("flows print as recorded (2.25 stays 2.25)", () => {
    const row = buildDataSheet({ header, samples: [s("x", { startedAt: t("15:00"), stoppedAt: t("16:00"), flowPreLpm: 2.25, flowPostLpm: 2.25 })], counts, sampleTypes: types }).rows[0];
    expect(row[3]).toBe("2.25 / 2.25");
  });
});

describe("pump calibration on the signed data sheet (code review 2026-12-14)", () => {
  it("Test job F: the 15:05 background sample started before the pump was calibrated (18:00) is under COMMENTS; no calibration is too", () => {
    const early = s("102926-10", { sampleType: "BG", purpose: "background", calibratedAt: t("18:00"), startedAt: t("15:05"), stoppedAt: t("15:41") });
    const none = s("102926-11", { calibratedAt: null, startedAt: t("15:50"), stoppedAt: t("17:50") });
    const sheet = buildDataSheet({ header: [], samples: [early, none], counts: new Map(), sampleTypes: [] });
    expect(sheet.comments).toContain("102926-10: the sample started before the pump was calibrated.");
    expect(sheet.comments).toContain("102926-11: no pump calibration recorded before this sample.");
  });
});
