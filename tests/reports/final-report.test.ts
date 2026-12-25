import { describe, expect, it } from "vitest";
import { buildDailyLog } from "@/lib/reports/daily-log";
import { buildDataSheet } from "@/lib/reports/data-sheet";
import { buildFinalReport, counted, type FinalReportInput, type FirmWording, reportRecords } from "@/lib/reports/final-report";
import { input, sample, setup, t } from "./daily-log-fixture";

// Test job F (one monitoring + clearance day, MD), invented names: background 15:05-15:41,
// area 15:50-17:50 and 15:52-17:51, clearance 18:05-19:25 at 15.0 LPM (8.5 and 5 fibers / 100 fields).
const samples = [
  sample({ id: "s1", code: "102926-01", sampleType: "FB", purpose: "blank", location: "Field blank", startedAt: null, stoppedAt: null, flowPreLpm: null, flowPostLpm: null, calibratedAt: null }),
  sample({ id: "s2", code: "102926-02", sampleType: "BG", purpose: "background", location: "Center of master bedroom closet", startedAt: t("15:05"), stoppedAt: t("15:41") }),
  sample({ id: "s5", code: "102926-05", sampleType: "FC", purpose: "clearance", location: "Inside containment, north", flowPreLpm: 15, flowPostLpm: 15, startedAt: t("18:05"), stoppedAt: t("19:25") }),
  sample({ id: "s6", code: "102926-06", sampleType: "FC", purpose: "clearance", location: "Inside containment, south", flowPreLpm: 15, flowPostLpm: 15, startedAt: t("18:05"), stoppedAt: t("19:25") }),
];
const counts = (fc: number) =>
  new Map([["s1", { fibers: 0, fields: 100 }], ["s2", { fibers: 2, fields: 100 }], ["s5", { fibers: fc, fields: 100 }], ["s6", { fibers: 5, fields: 100 }]]);
const types = [{ code: "FB", label: "Field blank" }, { code: "BG", label: "Background" }, { code: "FC", label: "Final clearance" }];
const log = buildDailyLog({ ...input, samples, setups: [setup] });
const signed = (fc = 8.5) => [{ signoffId: "so1", reportDate: "2026-10-29", content: { log, sheet: buildDataSheet({ header: log.header, samples, counts: counts(fc), sampleTypes: types }) } }];

// Invented wording (never the pilot firm's own text in the repository).
const wording: FirmWording = {
  firmName: "Test firm LLC",
  shortName: "TF",
  contactLine: "office@example.test",
  monitoring: {
    re: "Project monitoring at {address}",
    intro: "On {dates}, {firm} ({short}) monitored the removal of asbestos within {area} at {address}.",
    responsibilities: "Standard responsibilities paragraph.",
    airSampling: "Standard air sampling paragraph.",
  },
  clearance: { re: "Final clearance at {address}", intro: "On {dates}, {ih} cleared {area}.", visual: "Standard visual paragraph.", sampling: "{samples} air samples and {blanks} field blanks were collected." },
  scopeLeadIn: "The scope included:",
  resultPass: "Every final clearance sample was below 0.01 f/cc.",
  states: { MD: { reoccupancy: "MD re-occupancy sentence.", regulation: "MD regulation sentence." } },
};
const base = (over: Partial<FinalReportInput> = {}): FinalReportInput => ({
  kind: "monitoring",
  state: "MD",
  clientName: "Abatement Contractor (test)",
  address: "1 Test Street, Test City, MD",
  wording,
  facts: { reportDate: "2026-11-05", recipient: ["Contact One, President", "Abatement Contractor (test)"], greeting: "Dear Contact One:", area: "the residence" },
  scope: [{ location: "Master bedroom closet - ceiling", material: "Drywall and joint compound" }],
  visits: signed(),
  clearanceMinimum: 2,
  sections: { work_practices: [{ text: "Abatement personnel wore half-mask respirators with HEPA cartridges.", sources: ["D1-2.5"] }], observations: [], final_visual: [] },
  ...over,
});
const text = (r: ReturnType<typeof buildFinalReport>) => r.blocks.map((b) => ("text" in b ? b.text : "lines" in b ? b.lines.join(" ") : "rows" in b ? b.rows.flat().join(" ") : b.kind === "section" ? b.sentences.map((s) => s.text).join(" ") : "")).join("\n");

describe("the final report", () => {
  it("Test job F: the firm's wording filled in, the scope table, Table I from the signed data sheet, and the passing result", () => {
    const r = buildFinalReport(base());
    expect(r.problems).toEqual([]);
    expect(r.passes).toBe(true);
    const all = text(r);
    expect(all).toContain("On October 29, 2026, Test firm LLC (TF) monitored the removal of asbestos within the residence at 1 Test Street, Test City, MD.");
    expect(all).toContain("Re: Project monitoring at 1 Test Street, Test City, MD");
    expect(all).toContain("November 5, 2026");
    expect(all).toContain("Master bedroom closet - ceiling Drywall and joint compound");
    expect(all).toContain("MD re-occupancy sentence.");
    expect(all).toContain("Every final clearance sample was below 0.01 f/cc.");
    // 8.5 fibers / 100 fields on 1,200 L is about 0.0035 f/cc: below 0.01; the blank prints NFO.
    const table = r.blocks.filter((b) => b.kind === "table").at(-1)!;
    expect(table.kind === "table" && table.rows).toEqual([
      ["102926-01", "October 29, 2026", "FB", "Field blank", "NFO"],
      ["102926-02", "October 29, 2026", "BG", "Center of master bedroom closet", expect.any(String)],
      ["102926-05", "October 29, 2026", "FC", "Inside containment, north", "<0.01"],
      ["102926-06", "October 29, 2026", "FC", "Inside containment, south", "<0.01"],
    ]);
  });

  it("a clearance sample at or over 0.01 f/cc: no passing sentence, and it can't be signed", () => {
    const r = buildFinalReport(base({ visits: signed(40) }));
    expect(r.passes).toBe(false);
    expect(text(r)).not.toContain("Every final clearance sample was below 0.01 f/cc.");
    expect(r.problems.some((p) => p.startsWith("Final clearance sample 102926-05 is"))).toBe(true);
  });

  it("a background or area sample at or over 0.01 f/cc is flagged for the reviewer, without blocking signing", () => {
    expect(buildFinalReport(base()).reviewFlags).toEqual([]);
    const hot = signed();
    hot[0].content.sheet.rows[1][9] = "0.0163";
    const r = buildFinalReport(base({ visits: hot }));
    expect(r.reviewFlags).toEqual(["Sample 102926-02 (BG, Center of master bedroom closet, October 29, 2026) was 0.0163 f/cc, at or over 0.01. Decide whether the report should say so."]);
    expect(r.problems).toEqual([]);
    // The reviewer may write the result into the description: it's on the signed data sheet.
    const said = buildFinalReport(base({ visits: hot, sections: { work_practices: [], observations: [{ text: "Background sample 102926-02 was 0.0163 f/cc.", sources: null }], final_visual: [] } }));
    expect(said.problems).toEqual([]);
  });

  it("notifications and permits print after the scope table; missing ones block signing; 'not required' prints the reason", () => {
    const r = buildFinalReport(base({ notices: { neshap: "2026-10-20", doli: null, permits: "P-1 (test)", notNeeded: null, doliRequired: false } }));
    expect(text(r)).toContain("NESHAP notification: October 20, 2026 Permit numbers: P-1 (test)");
    expect(r.problems).toEqual([]);
    expect(buildFinalReport(base({ notices: { neshap: null, doli: null, permits: null, notNeeded: null, doliRequired: false } })).problems).toEqual([
      "The job has no NESHAP notification date (job page), and the report prints it.",
      "The job has no permit number (job page), and the report prints it.",
    ]);
    expect(text(buildFinalReport(base({ notices: { neshap: null, doli: null, permits: null, notNeeded: "Residential", doliRequired: false } })))).toContain("Notifications and permits: not required (Residential).");
  });

  it("Virginia friable work: DOLI still prints and is required whatever the 'not needed' reason, except residential", () => {
    const owner = buildFinalReport(base({ state: "VA", wording: { ...wording, states: { VA: { reoccupancy: "VA level.", regulation: "VA rules." } } }, notices: { neshap: null, doli: "2026-10-21", permits: null, notNeeded: "Owner-occupied", doliRequired: true } }));
    expect(text(owner)).toContain("DOLI notification: October 21, 2026");
    const missing = buildFinalReport(base({ notices: { neshap: "2026-10-20", doli: null, permits: "P-1", notNeeded: null, doliRequired: true } }));
    expect(missing.problems).toContain("Virginia job with friable material: the DOLI notice date is missing (job page), and the report prints it.");
  });

  it("missing notices show before the letter is filled in", () => {
    expect(buildFinalReport(base({ facts: null, notices: { neshap: null, doli: null, permits: "P-1", notNeeded: null, doliRequired: false } })).problems).toContain("The job has no NESHAP notification date (job page), and the report prints it.");
  });

  it("a work area short of its clearance samples (checked per area, as on the visit page) stops the letter", () => {
    const r = buildFinalReport(base({ clearanceShortfalls: ["Final clearance, Unit 2: 1 of 2 final clearance samples."] }));
    expect(r.passes).toBe(false);
    expect(r.problems).toContain("Final clearance, Unit 2: 1 of 2 final clearance samples.");
    expect(text(r)).not.toContain("Every final clearance sample was below 0.01 f/cc.");
  });

  it("one clearance sample is under the firm's minimum (2)", () => {
    const r = buildFinalReport(base({ clearanceMinimum: 3 }));
    expect(r.problems).toContain("Final clearance: 2 samples, the firm's minimum is 3.");
  });

  it("a description sentence with a number the records don't have is red and blocks signing", () => {
    const r = buildFinalReport(base({ sections: { work_practices: [{ text: "A crew of 5 workers was present.", sources: ["D1-4.2"] }], observations: [], final_visual: [] } }));
    const sec = r.blocks.find((b) => b.kind === "section");
    expect(sec?.kind === "section" && sec.sentences[0].problems).toEqual(["The number 5 isn't in the records this sentence came from."]);
    expect(r.problems).toContain("1 sentence in the description needs fixing (shown in red).");
  });

  it("missing wording, letter facts or state sentences are problems, never blanks", () => {
    expect(buildFinalReport(base({ wording: null })).problems).toContain("The firm's report wording isn't filled in yet (Report wording, on the home page: admins).");
    expect(buildFinalReport(base({ facts: null })).problems).toContain("Fill in the letter: report date, who it goes to and the greeting.");
    expect(buildFinalReport(base({ state: "VA" })).problems).toContain("The firm's report wording has no sentences for VA yet (Report wording, on the home page: admins).");
    expect(buildFinalReport(base({ sections: null })).problems).toContain("The description isn't drafted yet.");
    expect(buildFinalReport(base({ visits: [] })).problems[0]).toMatch(/No signed daily log yet/);
  });

  it("an unknown placeholder in the firm's wording is a problem", () => {
    const r = buildFinalReport(base({ wording: { ...wording, scopeLeadIn: "x", monitoring: { ...wording.monitoring, intro: "On {when}, ..." } } }));
    expect(r.problems).toContain('The firm\'s wording for "first paragraph" has {when}, which the app doesn\'t fill in.');
  });

  it("a final clearance job counts samples and blanks in words and digits", () => {
    const r = buildFinalReport(base({ kind: "clearance" }));
    expect(text(r)).toContain("two (2) air samples and one (1) field blanks were collected.");
    expect(counted(12)).toBe("twelve (12)");
    expect(counted(14)).toBe("fourteen (14)");
    expect(counted(24)).toBe("twenty-four (24)");
    expect(counted(105)).toBe("one hundred five (105)");
  });

  it("every {placeholder} is filled in, also before the scope table and in the state sentences", () => {
    const r = buildFinalReport(base({ wording: { ...wording, scopeLeadIn: "The scope at {address}:", states: { MD: { reoccupancy: "Level for {area}.", regulation: "Rules for {client}." } } } }));
    const all = text(r);
    expect(all).toContain("The scope at 1 Test Street, Test City, MD:");
    expect(all).toContain("Level for the residence.");
    expect(all).toContain("Rules for Abatement Contractor (test).");
    expect(all).not.toMatch(/\{\w+\}/);
  });

  it("an empty description section still shows (to write into); drafted from other signed logs: redraft before signing", () => {
    const r = buildFinalReport(base());
    expect(r.blocks.filter((b) => b.kind === "section").map((b) => b.kind === "section" && b.id)).toEqual(["work_practices", "observations", "final_visual"]);
    expect(buildFinalReport(base({ draftedFrom: ["so1"] })).problems).toEqual([]);
    expect(buildFinalReport(base({ draftedFrom: ["so-old"] })).problems[0]).toMatch(/^The signed daily logs changed since the description was drafted/);
  });

  it("records: every log line has an id by day, row and line", () => {
    const recs = reportRecords(signed());
    expect(recs[0]).toEqual({ id: "D1-1.1", date: "Thursday October 29, 2026", time: "1500", text: expect.stringContaining("arrived on site") });
    expect(new Set(recs.map((r) => r.id)).size).toBe(recs.length);
  });
});
