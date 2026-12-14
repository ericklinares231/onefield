import { describe, expect, it } from "vitest";
import { readWording, storedWording, wordingBoxes } from "@/lib/reports/firm-wording";

// Invented wording (never the pilot firm's own text in the repository).
const boxes: Record<string, string> = {
  firmName: "Test firm LLC",
  shortName: "TF",
  contactLine: "office@example.test",
  "monitoring.re": "Project monitoring at {address}",
  "monitoring.intro": "On {dates}, {firm} ({short}) monitored {area} at {address}.",
  "monitoring.responsibilities": "Responsibilities.",
  "monitoring.airSampling": "Air sampling.",
  "clearance.re": "Final clearance at {address}",
  "clearance.intro": "On {dates}, {ih} cleared {area}.",
  "clearance.visual": "Visual.",
  "clearance.sampling": "{samples} samples and {blanks} blanks.",
  scopeLeadIn: "The scope:",
  resultPass: "Passed.",
  "states.MD.reoccupancy": "MD level.",
  "states.MD.regulation": "MD rules.",
};

describe("the firm's report wording", () => {
  it("reads every box, keeps only the states filled in, and reads back the same", () => {
    const r = readWording({ ...boxes, "monitoring.intro": "  On {dates}, {firm}.\r\n" });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.wording.monitoring.intro).toBe("On {dates}, {firm}.");
    expect(Object.keys(r.wording.states)).toEqual(["MD"]);
    expect(storedWording(r.wording)).toEqual(r.wording);
    expect(wordingBoxes(r.wording)["states.MD.regulation"]).toBe("MD rules.");
  });

  it("an empty required box, a placeholder the app doesn't fill, and half a state are problems", () => {
    const r = readWording({ ...boxes, firmName: " ", resultPass: "On {when}.", "states.VA.reoccupancy": "VA level." });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.problems).toEqual([
      "Firm name as printed: fill this in.",
      expect.stringContaining("{when} isn't one the app fills in"),
      "VA: fill in both sentences, or leave both empty.",
    ]);
  });

  it("the firm name, short name and contact line take no {placeholders} (they print as typed)", () => {
    const r = readWording({ ...boxes, contactLine: "{address}" });
    expect(r.ok === false && r.problems).toEqual(["Contact line (email · phone): type it as printed; {placeholders} go in the paragraphs."]);
  });

  it("a stored value of the wrong shape counts as not filled in", () => {
    expect(storedWording(null)).toBeNull();
    expect(storedWording({ firmName: "x" })).toBeNull();
  });
});
