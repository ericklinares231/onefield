// Required cases from Test job G (the pilot firm's pre-demolition survey, text
// PDF, 62 bulk samples). The fixture is the report's body (pages 1-7) with the
// address, firm, people, lab and tenant businesses replaced; the samples,
// materials, results and conclusions are real. The real report never goes in
// the repository.
import { describe, expect, it } from "vitest";
import { findJobFields } from "@/lib/extract/job-fields";
import { findMaterials } from "@/lib/extract/materials";
import { isSurveyLayout } from "@/lib/extract/materials-survey";
import type { PageText } from "@/lib/extract/text";
import survey from "../fixtures/test-job-g-survey.json";

const pages: PageText[] = (survey as string[]).map((text, i) => ({ page: i + 1, text, method: "text" }));
const rows = findMaterials(pages);
const sample = (id: string) => {
  const row = rows.find((r) => r.notes[0] === `Sample ${id}`);
  if (!row) throw new Error(`No row for sample ${id}`);
  return row;
};
const acm = rows.filter((r) => !/^Trace/.test(r.asbestosContent ?? ""));
const trace = rows.filter((r) => /^Trace/.test(r.asbestosContent ?? ""));

describe("material list from a Test job G-style survey", () => {
  it("is read as a survey (summary table + sample inventory)", () => {
    expect(isSurveyLayout(pages)).toBe(true);
  });

  it("finds the 16 asbestos-containing samples and lists the 2 trace samples separately", () => {
    expect(acm).toHaveLength(16);
    expect(trace).toHaveLength(2);
    expect(trace.map((r) => r.notes[0])).toEqual(["Sample 110326-46", "Sample 110326-54"]);
  });

  it("copies the material and PLM result as printed", () => {
    expect(sample("110326-02")).toMatchObject({ material: "Joint Compound", asbestosContent: "2% chrysotile" });
    expect(sample("110326-43")).toMatchObject({ material: "Black Mastic", asbestosContent: "3% chrysotile" });
    expect(sample("110326-47")).toMatchObject({ material: "Black Mastic", asbestosContent: "4% chrysotile" });
  });

  it("takes categories from the conclusions: joint compound, yellow glue, caulking II; black mastic, floor tile I", () => {
    expect(sample("110326-02").category).toBe("category_2");
    expect(sample("110326-13").category).toBe("category_2");
    expect(sample("110326-22").category).toBe("category_2");
    expect(sample("110326-15").category).toBe("category_1");
    expect(sample("110326-39").category).toBe("category_1");
  });

  it("has no quantities: every row says so, none is guessed", () => {
    expect(rows.every((r) => r.quantity === null && r.unit === null)).toBe(true);
    expect(rows.every((r) => r.notes.includes("No quantity in the document"))).toBe(true);
  });

  it("copies the area and location from the sample inventory", () => {
    expect(sample("110326-26")).toMatchObject({ workArea: "Mezzanine" });
    expect(sample("110326-26").locations).toContain("Electrical room");
    expect(sample("110326-06").workArea).toBe("Main Building");
    expect(sample("110326-06").locations).toContain("Tenant A");
  });

  it("shows the reviewer where the summary and the inventory disagree (sample -07: joint compound vs drywall)", () => {
    expect(sample("110326-07").notes.some((n) => n.includes("summary table says") && /drywall/i.test(n))).toBe(true);
    // "Black Mastic" vs "Black residual mastic" is the same material: no note.
    expect(sample("110326-26").notes.some((n) => n.includes("summary table says"))).toBe(false);
  });

  it("trace rows are flagged for the reviewer (lab recommends TEM), never counted as asbestos-containing", () => {
    for (const r of trace) {
      expect(r.notes.some((n) => /Trace \(<1%\).*not counted as asbestos-containing.*TEM/.test(n))).toBe(true);
    }
  });

  it("records the page of the sample inventory row", () => {
    expect(sample("110326-02").sourcePage).toBe(4);
    expect(sample("110326-51").sourcePage).toBe(6);
  });

  it("reads the property address from the cover", () => {
    const f = findJobFields(pages);
    expect(f.address?.value).toBe("100 Test Street, Springfield, VA 22150");
    expect(f.state?.value).toBe("VA");
  });
});
