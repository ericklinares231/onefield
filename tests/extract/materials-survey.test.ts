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
  const row = rows.find((r) => r.sampleId === id);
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
    expect(trace.map((r) => r.sampleId)).toEqual(["110326-46", "110326-54"]);
    // Location, material and component are printed together in the inventory: named by the reviewer.
    expect(trace.map((r) => r.material)).toEqual(["Trace sample 110326-46", "Trace sample 110326-54"]);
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

  it("copies a location's sample cross-reference whole (\"to sample 46\"), not dropped as a page number", () => {
    expect(sample("110326-47").locations).toMatch(/sample 46/);
  });
});

describe("a survey reader that never drops a sample (edited copies of the look-alike)", () => {
  const edited = (from: string, to: string): PageText[] =>
    pages.map((p) => ({ ...p, text: p.text.includes(from) ? p.text.replace(from, to) : p.text }));
  const read = (ps: PageText[]) => findMaterials(ps);

  it("a sample positive in the inventory but missing from the summary table is listed and flagged", () => {
    // Take -13 (yellow glue) out of the summary table only.
    const rowsWithout = read(edited("110326-13  Yellow Glue  2% Chrysotile\n", ""));
    const r = rowsWithout.find((x) => x.sampleId === "110326-13");
    expect(r?.asbestosContent).toBe("2% chrysotile");
    expect(r?.notes).toContain("Positive in the sample inventory but not in the summary table. Check the page.");
  });

  it("a summary row whose result can't be read is kept and flagged, never skipped", () => {
    const r = read(edited("110326-13  Yellow Glue  2% Chrysotile", "110326-13  Yellow Glue  Chrysotile two percent")).find(
      (x) => x.sampleId === "110326-13",
    );
    expect(r?.asbestosContent).toBeNull();
    expect(r?.notes.some((n) => n.startsWith("Couldn't read the PLM result"))).toBe(true);
  });

  it("the summary says positive but the inventory says NAD: the reviewer is told", () => {
    // Inventory -04 (drywall) is NAD; add it to the summary as positive.
    const r = read(edited("110326-02  Joint Compound  2% Chrysotile", "110326-02  Joint Compound  2% Chrysotile\n110326-04  Drywall  2% Chrysotile")).find(
      (x) => x.sampleId === "110326-04",
    );
    expect(r?.notes.some((n) => /summary table says 2% chrysotile; the sample inventory says NAD/i.test(n))).toBe(true);
  });

  it("a paragraph report with a lab appendix of sample IDs isn't mistaken for a survey", () => {
    const appendix: PageText = {
      page: 9,
      text: "Laboratory Results (PLM)\nSample ID Description Result\n120126-01 Drywall NAD\n120126-02 Floor tile 2% Chrysotile\n120126-03 Mastic NAD",
      method: "text",
    };
    const paragraphReport: PageText = {
      page: 1,
      text: "Floor Tile - Tan: 2% chrysotile was detected, classified as a Category I non-friable ACM. Approximately 60 square feet is present.",
      method: "text",
    };
    expect(isSurveyLayout([paragraphReport, appendix])).toBe(false);
    expect(findMaterials([paragraphReport, appendix]).map((r) => r.material)).toContain("Floor Tile - Tan");
  });

  it("an area wrapped onto its own line inside a row (\"MEZZANINE\") is kept as the area", () => {
    const r = read(
      edited("110326-26  MEZZANINE  Electrical room  Black residual mastic  Floor  ", "110326-26\nMEZZANINE\nElectrical room  Black residual mastic  Floor  "),
    ).find((x) => x.sampleId === "110326-26");
    expect(r?.workArea).toBe("Mezzanine");
  });
});
