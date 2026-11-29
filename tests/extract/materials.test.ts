// The paragraph reader (reports written one paragraph per material, as other
// firms write them). The report below is fully invented: names, materials,
// percentages and quantities. The pilot firm's own surveys are tested in
// materials-survey.test.ts.
import { describe, expect, it } from "vitest";
import { totalsByMaterial } from "@/lib/calc/material-totals";
import { findMaterials } from "@/lib/extract/materials";
import { isSurveyLayout } from "@/lib/extract/materials-survey";
import type { PageText } from "@/lib/extract/text";

const PAGE_1 = [
  "Asbestos Inspection Report",
  "100 Test Street, Springfield, VA 22150",
  "",
  "Drywall Joint Compound: 2% chrysotile was detected in the drywall joint compound. The material was observed in good",
  "condition and is classified as a Category II non-friable ACM. Approximately 1,200 square feet of drywall joint compound",
  "is present on the 2nd floor.",
  "",
  "Pipe Elbow Mastic - Gray: 3% chrysotile was detected in the pipe elbow mastic. The ACM was observed in fair to good",
  'condition and is classified as Category I non-friable. Approximately 40 linear feet on the 1st floor, approximately 25',
  'linear feet on the 3" floor and approximately 30 linear feet on the 4th floor.',
  "",
  "Window Caulk - Gray: 2% chrysotile was detected in the window caulk, classified as a Category II non-friable ACM. Each",
  "window has about 4 linear feet per window; an estimated total of approximately 180 linear feet of window caulk is present.",
  "",
  "Floor Tile - Tan: 2% chrysotile was detected in the floor tile, classified as a Category I non-friable ACM. Approximately 60",
].join("\n");

const PAGE_2 = [
  "Asbestos Inspection Report",
  "100 Test Street, Springfield, VA 22150",
  "square feet of floor tile is present in the storage room.",
  "",
  "Nail Hanger Mastic - Brown: 2% chrysotile was detected in the nail hanger mastic, classified as a Category II",
  "non-friable ACM. Approximately 300 nail hangers were observed throughout the building.",
  "",
  "Fire Doors: The fire doors are assumed to contain asbestos and are classified as friable. The doors were not sampled.",
].join("\n");

const pages: PageText[] = [
  { page: 1, text: PAGE_1, method: "text" },
  { page: 2, text: PAGE_2, method: "text" },
];
const rows = findMaterials(pages);
const rowsFor = (name: string) => rows.filter((r) => r.material === name);
const totalFor = (name: string) => totalsByMaterial(rows).find((t) => t.material === name);

describe("material list from a report written in paragraphs (invented report)", () => {
  it("is not read as a survey", () => {
    expect(isSurveyLayout(pages)).toBe(false);
  });

  it("finds all 6 materials", () => {
    expect(new Set(rows.map((r) => r.material)).size).toBe(6);
  });

  it("one row per floor: 40 + 25 + 30 = 95 LF, and a scan's 3\" is read as 3rd", () => {
    const pipe = rowsFor("Pipe Elbow Mastic - Gray");
    expect(pipe.map((r) => r.quantity)).toEqual([40, 25, 30]);
    expect(pipe.map((r) => r.workArea)).toEqual(["1st floor", "3rd floor", "4th floor"]);
    expect(totalFor("Pipe Elbow Mastic - Gray")).toMatchObject({ total: 95, unit: "LF" });
  });

  it("reads category, content and condition", () => {
    expect(rowsFor("Drywall Joint Compound")[0]).toMatchObject({
      category: "category_2",
      asbestosContent: "2% chrysotile",
      condition: "good",
      quantity: 1200,
      unit: "SF",
      workArea: "2nd floor",
    });
    expect(rowsFor("Pipe Elbow Mastic - Gray")[0]).toMatchObject({ category: "category_1", condition: "fair to good" });
  });

  it("copies totals as printed and skips rates ('4 linear feet per window')", () => {
    expect(rowsFor("Window Caulk - Gray").map((r) => [r.quantity, r.unit])).toEqual([[180, "LF"]]);
  });

  it("a material that continues onto the next page is still read whole", () => {
    const tile = rowsFor("Floor Tile - Tan");
    expect(tile).toHaveLength(1);
    expect(tile[0]).toMatchObject({ quantity: 60, unit: "SF", category: "category_1", sourcePage: 1 });
  });

  it("uses a count only when no area or length is given", () => {
    expect(rowsFor("Nail Hanger Mastic - Brown").map((r) => [r.quantity, r.unit])).toEqual([[300, "each"]]);
  });

  it("assumed materials have no quantity and say so", () => {
    const fire = rowsFor("Fire Doors");
    expect(fire).toHaveLength(1);
    expect(fire[0]).toMatchObject({ quantity: null, unit: null, asbestosContent: "Assumed", category: "friable" });
    expect(fire[0].notes).toContain("No quantity in the document");
  });

  it("records the page each material was read from", () => {
    expect(rowsFor("Drywall Joint Compound")[0].sourcePage).toBe(1);
    expect(rowsFor("Nail Hanger Mastic - Brown")[0].sourcePage).toBe(2);
  });

  it("never fills in a work area the report doesn't name", () => {
    expect(rowsFor("Window Caulk - Gray")[0].workArea).toBeNull();
    expect(rowsFor("Floor Tile - Tan")[0].workArea).toBeNull();
  });
});

describe("scanned pages: the reader copes with typical misreads (invented scan)", () => {
  const scan: PageText[] = [
    { page: 1, text: "Asbestos Inspection Report\n100 Test Street, Springfield, VA 22150\n\nIntroduction text with no materials.", method: "ocr" },
    {
      page: 2,
      text: [
        "Asbestos Inspection Report",
        "100 Test Street, Springfield, VA 22150",
        "",
        "Ceiling Texture - White: 2% chrysotile was detected in the ceiling texture, classified as a Category Il non-friable ACM.",
        "Approximately 450 square feet of ceiling texture is present on the 1* floor.",
        "",
        "Nail Hanger Mastic - Gray: 2% chrysotile was detected, classified as a Category IT non-friable ACM. Approximately 120 nail",
        "hangers were observed throughout. i",
        "",
        "Window Glazing - Gray: 3% chrysotile was detected in the window glazing, classified as a Category II non-friable ACM.",
        "Approximately 90 linear feet of window glazing is present.",
      ].join("\n"),
      method: "ocr",
    },
  ];
  const scanned = findMaterials(scan);
  const one = (name: string) => scanned.filter((r) => r.material === name);

  it('reads "Category Il" and "Category IT" as Category II', () => {
    expect(one("Ceiling Texture - White")[0].category).toBe("category_2");
    expect(one("Nail Hanger Mastic - Gray")[0].category).toBe("category_2");
  });

  it('a stray mark after a period ("throughout. i") still ends the material; the next one is read on its own', () => {
    expect(one("Nail Hanger Mastic - Gray").map((r) => [r.quantity, r.unit])).toEqual([[120, "each"]]);
    expect(one("Window Glazing - Gray").map((r) => [r.quantity, r.unit])).toEqual([[90, "LF"]]);
  });

  it('a scan\'s "1*" floor is read as 1st, and the page is the one the material starts on', () => {
    expect(one("Ceiling Texture - White")[0]).toMatchObject({ quantity: 450, unit: "SF", workArea: "1st floor", sourcePage: 2 });
  });
});
