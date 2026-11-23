import { describe, expect, it } from "vitest";
import type { BriefingAnswers } from "@/lib/checks/briefing";
import { inspectionBullets, itemsFor, PRE_WORK_ITEMS } from "@/lib/checklists/pre-work";

const briefing: BriefingAnswers = {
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
};

describe("inspectionBullets", () => {
  it("a day with no tapped items produces no findings (only the manometer is recorded)", () => {
    // The "did the daily visual inspection, manometer -0.022" case: nothing tapped, nothing invented.
    expect(inspectionBullets([], briefing, "basement bedroom")).toEqual([]);
  });
  it("only tapped items become bullets, in checklist order", () => {
    const bullets = inspectionBullets(
      [
        { item: "workers_ppe", result: "ok", note: null },
        { item: "negative_air", result: "ok", note: null },
      ],
      briefing,
      "basement bedroom",
    );
    expect(bullets.map((b) => b.text)).toEqual([
      "1 negative air machine was installed and properly exhausting to the exterior",
      "workers were prepared with half mask respirators and full body protective suits",
    ]);
  });
  it("takes the machine count from the briefing", () => {
    const [b] = inspectionBullets([{ item: "negative_air", result: "ok", note: null }], { ...briefing, negativeAirCount: 3 }, "x");
    expect(b.text).toBe("3 negative air machines were installed and properly exhausting to the exterior");
  });
  it("adds the tech's own words, and shows a problem with its note", () => {
    const bullets = inspectionBullets(
      [
        { item: "removal_equipment", result: "ok", note: "grinders for flooring and mastic" },
        { item: "poly_and_barriers", result: "problem", note: "barrier open at the HVAC vent" },
      ],
      briefing,
      "basement bedroom",
    );
    expect(bullets[0]).toMatchObject({ problem: true, text: expect.stringContaining("barrier open at the HVAC vent") });
    expect(bullets[1].text).toBe("removal equipment was staged (grinders for flooring and mastic)");
  });
  it("refuses a problem with no note", () => {
    expect(() => inspectionBullets([{ item: "tools_staged", result: "problem", note: " " }], briefing, "x")).toThrow();
  });
});

describe("itemsFor", () => {
  it("shows all 9 items with containment and machines", () => {
    expect(itemsFor(briefing)).toEqual([...PRE_WORK_ITEMS]);
  });
  it("drops containment, decon and negative air items when there's no containment", () => {
    const items = itemsFor({ ...briefing, containment: "none", decon: null, negativeAirCount: null, exhaust: null });
    expect(items).not.toContain("containment_built");
    expect(items).not.toContain("decon_unit");
    expect(items).not.toContain("negative_air");
    expect(items).toHaveLength(5);
  });
});
