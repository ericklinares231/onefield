import { describe, expect, it } from "vitest";
import { buildDailyLog, type DailyLogInput, logDate, logTime } from "@/lib/reports/daily-log";
import type { MorningSetup } from "@/lib/db/morning-setup";
import type { AirSample } from "@/lib/db/samples";

// Test job F's real times (Oct 29, 2026, Maryland, EDT = UTC-4), invented names
// and address. Arrived 15:00; background sample 15:05-15:41 at 10.0 LPM; area
// samples 15:50-17:50 and 15:52-17:51; clearance 18:05-19:25 at 15.0 LPM.
const EDT = -240;
const t = (hhmm: string) => `2026-10-29T${String(Number(hhmm.slice(0, 2)) + 4).padStart(2, "0")}:${hhmm.slice(3)}:00.000Z`;

const briefing = {
  id: "b1",
  jobId: "j1",
  visitId: "v1",
  workArea: "Master bedroom closet",
  at: t("15:02"),
  savedAt: t("15:02"),
  enteredLater: false,
  laterReason: null,
  carriedFrom: null,
  answers: {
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
  },
} as unknown as MorningSetup["briefing"];

const setup: MorningSetup = {
  briefing,
  previous: null,
  work: null,
  inspection: {
    id: "i1",
    briefingId: "b1",
    at: t("15:41"),
    savedAt: t("15:41"),
    enteredLater: false,
    laterReason: null,
    manometer: { reading: -0.012 },
    workAuthorized: false,
    notAuthorizedReason: "Work stopped: manometer -0.012 in. w.c. does not meet -0.020 in. w.c.",
    crew: { licensed: true, workers: 3 },
    items: [
      { item: "containment_built", result: "ok", note: null },
      { item: "signage", result: "problem", note: "No sign on the decon entrance" },
    ],
    rechecks: [
      {
        id: "r1",
        at: t("15:48"),
        savedAt: t("15:48"),
        enteredLater: false,
        laterReason: null,
        cause: "Exhaust hose off",
        fix: "Reattached",
        reading: -0.025,
        workAuthorized: true,
      },
    ],
  },
};

const sample = (over: Partial<AirSample>): AirSample => ({
  id: "s",
  code: "102926-03",
  workArea: "Master bedroom closet",
  sampleType: "BG",
  purpose: "background",
  method: "PCM",
  location: "Center of master bedroom closet",
  utcOffsetMinutes: EDT,
  flowPreLpm: 10,
  calibratedAt: t("15:04"),
  startedAt: t("15:05"),
  startEnteredLater: false,
  startReason: null,
  stoppedAt: t("15:41"),
  flowPostLpm: 10,
  stopEnteredLater: false,
  stopReason: null,
  workerId: null,
  ...over,
});

const input: DailyLogInput = {
  clientName: "Abatement Contractor (test)",
  address: "1 Test Street, Test City, MD",
  reportDate: "2026-10-29",
  utcOffsetMinutes: EDT,
  ih: "IH One",
  onSite: { from: "15:00", to: "19:30" },
  visit: { checkedInAt: t("15:00"), checkedOutAt: t("19:30"), checkoutEnteredLater: false, checkoutReason: null },
  setups: [setup],
  scopes: [],
  materials: [],
  samples: [
    sample({ id: "s3" }),
    sample({ id: "s1", code: "102926-01", sampleType: "FB", purpose: "blank", startedAt: null, stoppedAt: null, flowPreLpm: null, flowPostLpm: null }),
    sample({ id: "s6", code: "102926-06", sampleType: "FC", purpose: "clearance", location: "West of decon entrance", flowPreLpm: 15, flowPostLpm: 15, startedAt: t("18:05"), stoppedAt: t("19:25") }),
  ],
  lines: [
    { id: "l1", at: t("17:00"), savedAt: t("17:00"), body: "Crew removing ceiling drywall.  Wet methods in use.", enteredLater: false, laterReason: null },
    { id: "l2", at: t("18:00"), savedAt: t("18:40"), body: "Final visual: passed.", enteredLater: true, laterReason: "Forgot to log it" },
  ],
};

describe("the daily log as it prints", () => {
  const log = buildDailyLog(input);

  it("the firm's header lines, in its order and words", () => {
    expect(log.title).toBe("Asbestos Monitoring Project Daily Log");
    expect(log.header).toEqual([
      ["Date", "Thursday October 29, 2026"],
      ["Client", "Abatement Contractor (test)"],
      ["Project", "1 Test Street, Test City, MD"],
      ["Work Location", "Master bedroom closet"],
      ["Industrial Hygienist", "IH One"],
    ]);
  });

  it("no lunch, hours, mileage or expenses on the log (they stay in the app)", () => {
    const all = JSON.stringify(log);
    for (const word of ["Lunch", "Total hours", "Mileage", "Expenses"]) expect(all).not.toContain(word);
  });

  it("rows in time order, times written 1500 in the visit's own time zone", () => {
    expect(log.rows.map((r) => r.time)).toEqual(["1500", "1502", "1505", "1541", "1541", "1548", "1700", "1800", "1805", "1925", "1930"]);
    expect(log.rows[0].lines).toEqual(["IH One arrived on site."]);
    expect(log.rows.at(-1)?.lines).toEqual(["IH One left the site."]);
  });

  it("the tech's notes word for word; entered later says so", () => {
    expect(log.rows.find((r) => r.time === "1700")?.lines).toEqual(["Crew removing ceiling drywall.  Wet methods in use."]);
    expect(log.rows.find((r) => r.time === "1800")?.lines).toEqual(["Final visual: passed.", "(Entered later: Forgot to log it)"]);
  });

  it("the inspection lists only the items tapped, problems in the tech's words, and the worked-out manometer result", () => {
    const insp = log.rows.find((r) => r.lines[0].startsWith("Pre-work inspection"))!;
    expect(insp.lines).toEqual([
      "Pre-work inspection, Master bedroom closet:",
      expect.stringContaining("3"),
      "The IH observed the following:",
      "• containment had been constructed within the Master bedroom closet work area",
      expect.stringContaining("problem noted: No sign on the decon entrance"),
      "Manometer -0.012 in. w.c.: does not meet -0.020 in. w.c.",
      "Work stopped: manometer -0.012 in. w.c. does not meet -0.020 in. w.c.",
    ]);
    expect(log.rows.find((r) => r.time === "1548")?.lines).toEqual([
      "Re-check, Master bedroom closet: cause: Exhaust hose off. Fixed: Reattached.",
      "Manometer -0.025 in. w.c.: passes.",
      "Work authorized.",
    ]);
  });

  it("samples at their pump taps (field blanks have none and stay on the data sheet)", () => {
    expect(log.rows.find((r) => r.time === "1505")?.lines).toEqual([
      "Started sample 102926-03 (BG, PCM), Master bedroom closet: Center of master bedroom closet. Pump at 10.0 LPM.",
    ]);
    expect(log.rows.find((r) => r.time === "1925")?.lines).toEqual(["Stopped sample 102926-06 (FC, PCM). Pump at 15.0 LPM."]);
    expect(JSON.stringify(log)).not.toContain("102926-01");
  });

  it("no inspection items tapped: no findings are listed", () => {
    const quiet = buildDailyLog({ ...input, setups: [{ ...setup, inspection: { ...setup.inspection!, items: [] } }] });
    const insp = quiet.rows.find((r) => r.lines[0].startsWith("Pre-work inspection"))!;
    expect(insp.lines).not.toContain("The IH observed the following:");
  });
});

describe("nothing missing is printed as a blank or a guess", () => {
  it("no full name, a sample with no stop, a material gone from the list: problems to fix, listed", () => {
    const log = buildDailyLog({
      ...input,
      ih: null,
      samples: [sample({ id: "s9", code: "102926-09", stoppedAt: null, flowPostLpm: null })],
      scopes: [
        {
          id: "sc1", briefingId: "b1", visitId: "v1", at: t("15:10"), savedAt: t("15:10"), enteredLater: false, laterReason: null,
          noRemoval: false, carriedFrom: null, changes: [],
          items: [{ id: "it1", scopeId: "sc1", materialId: "m-gone", typedMaterial: null, typedLocation: null, removalMethod: "wet_removal", removalOther: null, at: t("15:10"), savedAt: t("15:10"), enteredLater: false, laterReason: null }],
        } as unknown as DailyLogInput["scopes"][number],
      ],
    });
    expect(log.problems).toEqual([
      expect.stringContaining("no full name"),
      expect.stringContaining("no longer on the job's material list"),
      expect.stringContaining("102926-09 has no stop recorded"),
    ]);
    expect(JSON.stringify(log.rows)).not.toContain("null");
  });

  it("a complete visit has no problems", () => {
    expect(buildDailyLog(input).problems).toEqual([]);
  });

  it("work location also from samples when there's no briefing", () => {
    const log = buildDailyLog({ ...input, setups: [], samples: [sample({ workArea: "Unit 2B" })] });
    expect(log.header[3]).toEqual(["Work Location", "Unit 2B"]);
    expect(buildDailyLog({ ...input, setups: [], samples: [] }).problems).toContain("No work area was recorded on this visit (no briefing or sample).");
  });
});

describe("printed as recorded", () => {
  it("arrival and departure use the on-site times confirmed in the visit details, and say when they differ from the taps", () => {
    const log = buildDailyLog({ ...input, onSite: { from: "14:30", to: "19:30" } });
    expect(log.rows[0]).toMatchObject({ time: "1430", lines: ["IH One arrived on site.", "(Arrival time corrected in the visit details; the check-in tap said 1500.)"] });
    expect(log.rows.at(-1)).toMatchObject({ time: "1930", lines: ["IH One left the site."] });
  });

  it("rows at the same time come out in the same order whatever order the records arrive in", () => {
    const a = { id: "la", at: t("17:00"), savedAt: t("17:00"), body: "Alpha note", enteredLater: false, laterReason: null };
    const b = { id: "lb", at: t("17:00"), savedAt: t("17:00"), body: "Bravo note", enteredLater: false, laterReason: null };
    expect(JSON.stringify(buildDailyLog({ ...input, lines: [a, b] }))).toBe(JSON.stringify(buildDailyLog({ ...input, lines: [b, a] })));
  });

  it("arrival stays first and departure last, even with an entry timed outside the taps", () => {
    const early = { id: "l0", at: t("14:45"), savedAt: t("16:00"), body: "Walked the site before checking in.", enteredLater: true, laterReason: "Late check-in" };
    const log = buildDailyLog({ ...input, lines: [early, ...input.lines] });
    expect(log.rows[0].lines[0]).toBe("IH One arrived on site.");
    expect(log.rows[1].lines[0]).toBe("Walked the site before checking in.");
  });

  it("flows print as recorded (2.25 stays 2.25)", () => {
    const log = buildDailyLog({ ...input, samples: [sample({ flowPreLpm: 2.25, flowPostLpm: 2.5 })] });
    expect(JSON.stringify(log.rows)).toContain("Pump at 2.25 LPM.");
    expect(JSON.stringify(log.rows)).toContain("Pump at 2.5 LPM.");
  });

  it("a note's own line breaks are kept; characters Word can't hold are removed", () => {
    const note = { ...input.lines[0], body: "Pump 3 faulted\nReplaced with pump 5\u000B\u0001\r\nRestarted 13:10" };
    const log = buildDailyLog({ ...input, lines: [note] });
    expect(log.rows.find((r) => r.time === "1700")?.lines).toEqual(["Pump 3 faulted", "Replaced with pump 5", "Restarted 13:10"]);
  });
});

describe("dates and times as the firm writes them", () => {
  it("weekday month day, year", () => {
    expect(logDate("2026-10-29")).toBe("Thursday October 29, 2026");
    expect(() => logDate("10/29/2026")).toThrow();
  });
  it("24-hour HHMM in the visit's zone, across midnight UTC", () => {
    expect(logTime("2026-10-30T02:30:00.000Z", EDT)).toBe("2230");
    expect(logTime("2026-12-12T14:05:00.000Z", -300)).toBe("0905");
  });
});

describe("the Word file", () => {
  it("opens as a Word file: the daily log, then the landscape data sheet, the draft mark, typed text kept as text", async () => {
    const { visitPaperworkDocx } = await import("@/lib/reports/daily-log-docx");
    const { buildDataSheet } = await import("@/lib/reports/data-sheet");
    const JSZip = (await import("jszip")).default;
    const tricky = { ...input, lines: [{ ...input.lines[0], body: "Bags <w:t>sealed</w:t> & labeled" }] };
    const log = buildDailyLog(tricky);
    const sheet = buildDataSheet({ header: log.header, samples: input.samples, counts: new Map([["s1", { fibers: 0, fields: 100 }]]), sampleTypes: [{ code: "FB", label: "Field Blank" }] });
    const file = await visitPaperworkDocx(log, sheet, "Firm A (test)");
    const zip = await JSZip.loadAsync(file);
    const body = await zip.file("word/document.xml")!.async("string");
    const head = (await Promise.all(Object.keys(zip.files).filter((n) => /word\/(header|footer)\d*\.xml/.test(n)).map((n) => zip.file(n)!.async("string")))).join("");
    expect(body).toContain("Asbestos Monitoring Project Daily Log");
    expect(body).toContain("Thursday October 29, 2026");
    expect(body).toContain("Bags &lt;w:t&gt;sealed&lt;/w:t&gt; &amp; labeled");
    expect(body).toContain("Asbestos Monitoring Data Sheet");
    expect(body).toContain("Results F/cc");
    expect(body).toContain("NFO");
    expect(body).toMatch(/w:orient="landscape"/);
    expect(head).toContain("Draft: not yet reviewed");
    expect(head).toContain("Reviewed by:");
    expect(head).toContain("Firm A (test)");
  });
});

describe("the signed Word file", () => {
  it("no draft mark; Reviewed by with the initials, the signature image and the date", async () => {
    const { visitPaperworkDocx } = await import("@/lib/reports/daily-log-docx");
    const { buildDataSheet } = await import("@/lib/reports/data-sheet");
    const { createCanvas } = await import("@napi-rs/canvas");
    const JSZip = (await import("jszip")).default;
    const log = buildDailyLog(input);
    const sheet = buildDataSheet({ header: log.header, samples: input.samples, counts: new Map(), sampleTypes: [] });
    const png = new Uint8Array(createCanvas(300, 100).toBuffer("image/png"));
    const zip = await JSZip.loadAsync(await visitPaperworkDocx(log, sheet, "Firm A (test)", { name: "Test Reviewer", initials: "TR", signedAtText: "signed Oct 29, 2026 20:05", signaturePng: png }));
    const parts = await Promise.all(Object.keys(zip.files).filter((n) => /word\/(header|footer)\d*\.xml/.test(n)).map((n) => zip.file(n)!.async("string")));
    const head = parts.join("");
    expect(head).not.toContain("Draft: not yet reviewed");
    expect(head).toContain("Reviewed by: TR");
    expect(head).toContain("Test Reviewer, signed Oct 29, 2026 20:05");
    expect(Object.keys(zip.files).some((n) => n.startsWith("word/media/"))).toBe(true);
  });
});
