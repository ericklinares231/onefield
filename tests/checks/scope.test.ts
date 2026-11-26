// Today's scope against the material list. Uses the Test job A inspection
// report's rows (scanned text, names and address replaced), read by the app.
import { describe, expect, it } from "vitest";
import {
  carriedMaterialIds,
  jobHasList,
  type ListRow,
  needsScopeChange,
  scopeFlag,
  scopeStatus,
  splitByArea,
  whatTheListSays,
} from "@/lib/checks/scope";
import { findMaterials } from "@/lib/extract/materials";
import type { PageText } from "@/lib/extract/text";
import scanned from "../fixtures/test-job-a-inspection-ocr.json";

const pages: PageText[] = (scanned as string[]).map((text, i) => ({ page: i + 1, text, method: "ocr" }));
const reportRows: ListRow[] = findMaterials(pages).map((r, i) => ({
  id: `row-${i}`,
  workArea: r.workArea,
  material: r.material,
  locations: r.locations,
  quantity: r.quantity,
  unit: r.unit,
  source: "inspection_report",
  sourceDetail: null,
  confirmed: false,
}));

const row = (over: Partial<ListRow>): ListRow => ({
  id: "x",
  workArea: "4th floor",
  material: "Floor Mastic - Black",
  locations: null,
  quantity: null,
  unit: null,
  source: "inspection_report",
  sourceDetail: null,
  confirmed: true,
  ...over,
});

describe("scope picked from the material list", () => {
  it('"floor tile and mastic, Suites 410/470" is flagged: the report lists floor mastic under carpet there', () => {
    const pick = { materialId: null, typedMaterial: "floor tile and mastic", typedLocation: "Suites 410/470" } as const;
    const status = scopeStatus(pick, reportRows, "4th floor");
    expect(status.kind).toBe("not-on-list");
    expect(needsScopeChange(status)).toBe(true);
    expect(scopeFlag(status, "4th floor", null)?.level).toBe("review");

    // What the list says at Suites 410 and 470: floor mastic below carpet only, no floor tile.
    const records = whatTheListSays(pick.typedMaterial, pick.typedLocation, reportRows, "4th floor");
    expect(records.atLocation.map((r) => [r.material, r.quantity])).toEqual([
      ["Floor Mastic - Black", 820],
      ["Floor Mastic - Black", 268],
    ]);
    expect(records.atLocation.every((r) => (r.locations ?? "").includes("below carpet"))).toBe(true);
    expect(records.atLocation.some((r) => /tile|VFT/i.test(r.material))).toBe(false);
  });

  it("a material removed that isn't on the list needs a scope change record; once recorded it's no longer flagged for review", () => {
    const pick = { materialId: null, typedMaterial: "Brown adhesive dots", typedLocation: "elevator CMU walls" } as const;
    const status = scopeStatus(pick, reportRows, "3rd floor");
    expect(scopeFlag(status, "3rd floor", null)).toMatchObject({ level: "review" });
    expect(scopeFlag(status, "3rd floor", { approvedBy: "Owner rep", basis: "assumed" })).toEqual({
      level: "info",
      text: "Scope change recorded: approved by Owner rep, assumed.",
    });
    // Nothing on the list at that place, but the same material is listed elsewhere.
    const records = whatTheListSays(pick.typedMaterial, pick.typedLocation, reportRows, "3rd floor");
    expect(records.atLocation).toEqual([]);
    expect(records.sameMaterialElsewhere.map((r) => r.material)).toContain("Dot Mastic - Brown");
  });

  it("a row picked from another work area is flagged as not on this work area's list", () => {
    const rows = [row({ id: "a", workArea: "1st floor", material: "Dot Mastic - Brown" })];
    const status = scopeStatus({ materialId: "a", typedMaterial: null, typedLocation: null }, rows, "3rd floor");
    expect(status.kind).toBe("other-area");
    expect(needsScopeChange(status)).toBe(true);
    expect(scopeFlag(status, "3rd floor", null)?.text).toContain("Not on the 3rd floor list (listed for 1st floor)");
  });

  it("work areas match ignoring case and spaces", () => {
    const rows = [row({ id: "a", workArea: " 4th Floor " })];
    expect(scopeStatus({ materialId: "a", typedMaterial: null, typedLocation: null }, rows, "4th floor").kind).toBe("on-list");
  });

  it("a row with no work area yet is flagged for the reviewer, without needing a scope change", () => {
    const rows = [row({ id: "a", workArea: null })];
    const status = scopeStatus({ materialId: "a", typedMaterial: null, typedLocation: null }, rows, "4th floor");
    expect(status.kind).toBe("no-area");
    expect(needsScopeChange(status)).toBe(false);
    expect(scopeFlag(status, "4th floor", null)?.level).toBe("review");
  });

  it("a confirmed row on this work area's list has no flag; an unconfirmed one says so", () => {
    const pick = { materialId: "a", typedMaterial: null, typedLocation: null } as const;
    expect(scopeFlag(scopeStatus(pick, [row({ id: "a" })], "4th floor"), "4th floor", null)).toBeNull();
    expect(scopeFlag(scopeStatus(pick, [row({ id: "a", confirmed: false })], "4th floor"), "4th floor", null)).toEqual({
      level: "info",
      text: "Not confirmed by the reviewer yet.",
    });
  });

  it("rows the tech entered on site carry 'entered by tech' and their source", () => {
    const rows = [row({ id: "a", source: "tech_entered", sourceDetail: "Supervisor briefing", confirmed: false })];
    const flag = scopeFlag(scopeStatus({ materialId: "a", typedMaterial: null, typedLocation: null }, rows, "4th floor"), "4th floor", null);
    expect(flag).toEqual({
      level: "info",
      text: "Entered by tech (Supervisor briefing). The reviewer confirms it before reports are signed.",
    });
  });

  it("splits the list: this work area, other work areas, rows with no work area", () => {
    const rows = [row({ id: "a" }), row({ id: "b", workArea: "3rd floor" }), row({ id: "c", workArea: null })];
    const split = splitByArea(rows, "4th floor");
    expect([split.here, split.elsewhere, split.noArea].map((g) => g.map((r) => r.id))).toEqual([["a"], ["b"], ["c"]]);
  });
});

describe("which jobs have a list to pick from", () => {
  it("a job with rows from the report has a list", () => {
    expect(jobHasList(reportRows)).toBe(true);
  });

  it("an address-only job (no rows, or only unconfirmed rows the tech entered) has no list yet", () => {
    expect(jobHasList([])).toBe(false);
    expect(jobHasList([row({ source: "tech_entered", confirmed: false })])).toBe(false);
  });

  it("once the reviewer confirms a tech's row, the list works like one from a report", () => {
    expect(jobHasList([row({ source: "tech_entered", confirmed: true })])).toBe(true);
  });
});

describe("the next day's scope starts from the last one", () => {
  it("carries list rows, and typed items as the row their scope change added; never typed items without one", () => {
    const rows = [row({ id: "a" }), row({ id: "added" })];
    const earlier = [
      { materialId: "a", typedMaterial: null, typedLocation: null, addedMaterialId: null },
      { materialId: null, typedMaterial: "dots", typedLocation: "walls", addedMaterialId: "added" },
      { materialId: null, typedMaterial: "caulk", typedLocation: "windows", addedMaterialId: null },
      { materialId: "gone", typedMaterial: null, typedLocation: null, addedMaterialId: null },
    ];
    expect(carriedMaterialIds(earlier, rows)).toEqual(["a", "added"]);
  });
});
