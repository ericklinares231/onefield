import { describe, expect, it } from "vitest";
import { buildDailyLog } from "@/lib/reports/daily-log";
import { buildDataSheet } from "@/lib/reports/data-sheet";
import { buildFinalReport, type FinalReportInput } from "@/lib/reports/final-report";
import { finalReportDocx } from "@/lib/reports/final-report-docx";
import { signedFinalContent } from "@/lib/reports/final-report-signed";
import { input, setup } from "./daily-log-fixture";

// Test job F's day (invented names), signed; invented firm wording.
const log = buildDailyLog({ ...input, setups: [setup] });
const sheet = buildDataSheet({ header: log.header, samples: input.samples, counts: new Map(), sampleTypes: [] });
const w = "Standard paragraph.";
const reportInput: FinalReportInput = {
  kind: "monitoring",
  state: "MD",
  clientName: "Abatement Contractor (test)",
  address: "1 Test Street, Test City, MD",
  wording: {
    firmName: "Test firm LLC", shortName: "TF", contactLine: "office@example.test",
    monitoring: { re: "Project monitoring at {address}", intro: "On {dates}, {firm} monitored {area}.", responsibilities: w, airSampling: w },
    clearance: { re: w, intro: w, visual: w, sampling: w }, scopeLeadIn: "The scope:", resultPass: w,
    states: { MD: { reoccupancy: "MD level.", regulation: "MD rules." } },
  },
  facts: { reportDate: "2026-11-05", recipient: ["Contact One, President"], greeting: "Dear Contact One:", area: "the residence" },
  scope: [{ location: "Master bedroom closet - ceiling", material: "Drywall and joint compound" }],
  visits: [{ signoffId: "so1", reportDate: "2026-10-29", content: { log, sheet } }],
  clearanceMinimum: 2,
  sections: { work_practices: [{ text: "The supervisor reported full containment.", sources: ["D1-2.3"] }], observations: [{ text: "The manometer read -0.012 in. w.c.", sources: ["D1-4.6"] }], final_visual: [] },
};

describe("the signed final report as a Word file", () => {
  it("has the letter, the description, the signer and the appended daily log, with the visits left out", async () => {
    const { createCanvas } = await import("@napi-rs/canvas");
    const png = new Uint8Array(createCanvas(300, 100).toBuffer("image/png"));
    const content = signedFinalContent(buildFinalReport(reportInput), reportInput, [{ when: "Dec 13, 2026", who: "Tech One", reason: "Trip cancelled", by: "Reviewer R", at: "2026-12-13T19:33:00Z" }]);
    const file = await finalReportDocx(content, { name: "Test Reviewer", titles: ["Senior Industrial Hygienist"], signedAtText: "signed Nov 5, 2026 10:00", signaturePng: png }, new Map());
    const JSZip = (await import("jszip")).default;
    const xml = await (await JSZip.loadAsync(file)).file("word/document.xml")!.async("string");
    const text = xml.replace(/<[^>]+>/g, "");
    for (const s of [
      "Test firm LLC",
      "Re: Project monitoring at 1 Test Street, Test City, MD",
      "On October 29, 2026, Test firm LLC monitored the residence.",
      "The supervisor reported full containment. ",
      "The manometer read -0.012 in. w.c.",
      "Test Reviewer",
      "Senior Industrial Hygienist",
      "APPENDIX A",
      "Dec 13, 2026 (Tech One): Trip cancelled (decided by Reviewer R)",
      "Asbestos Monitoring Project Daily Log",
      "Thursday October 29, 2026",
    ])
      expect(text).toContain(s.trim());
  });
});
