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
  it("opens as a Word file with the firm's words, the draft mark, and typed text kept as text", async () => {
    const { dailyLogDocx } = await import("@/lib/reports/daily-log-docx");
    const JSZip = (await import("jszip")).default;
    const tricky = { ...input, lines: [{ ...input.lines[0], body: "Bags <w:t>sealed</w:t> & labeled" }] };
    const file = await dailyLogDocx(buildDailyLog(tricky), "Firm A (test)");
    const zip = await JSZip.loadAsync(file);
    const body = await zip.file("word/document.xml")!.async("string");
    const head = (await Promise.all(Object.keys(zip.files).filter((n) => /word\/(header|footer)\d*\.xml/.test(n)).map((n) => zip.file(n)!.async("string")))).join("");
    expect(body).toContain("Asbestos Monitoring Project Daily Log");
    expect(body).toContain("Thursday October 29, 2026");
    expect(body).toContain("Bags &lt;w:t&gt;sealed&lt;/w:t&gt; &amp; labeled");
    expect(head).toContain("Draft: not yet reviewed");
    expect(head).toContain("Reviewed by:");
    expect(head).toContain("Firm A (test)");
  });
});
