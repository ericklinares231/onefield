import { describe, expect, it } from "vitest";
import type { BriefingAnswers } from "@/lib/checks/briefing";
import { inspectionBullets, itemsFor, PRE_WORK_ITEMS, type PreWorkItem } from "@/lib/checklists/pre-work";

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
        { item: "negative_air_machines", result: "ok", note: null },
      ],
      briefing,
      "basement bedroom",
    );
    expect(bullets.map((b) => b.text)).toEqual([
      "1 negative air machine was installed",
      "workers were prepared with half mask respirators and full body protective suits",
    ]);
  });
  it("takes the machine count from the briefing", () => {
    const [b] = inspectionBullets([{ item: "negative_air_machines", result: "ok", note: null }], { ...briefing, negativeAirCount: 3 }, "x");
    expect(b.text).toBe("3 negative air machines were installed");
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

describe("the setup boxes (IH, 2026-11-28)", () => {
  it("one tap each for decon, signage, sealing, machines and exhaust", () => {
    const bullets = inspectionBullets(
      [
        "decon_units", "signage", "seal_windows", "seal_vents", "seal_ducts", "seal_light_fixtures", "seal_sprinklers", "exhaust",
      ].map((item) => ({ item: item as PreWorkItem, result: "ok" as const, note: null })),
      { ...briefing, negativeAirCount: 2 },
      "x",
    );
    expect(bullets.map((b) => b.text)).toEqual([
      "the three-stage decontamination unit was properly constructed",
      "warning signage was posted",
      "windows were sealed",
      "vents were sealed",
      "ducts were sealed",
      "light fixtures were sealed",
      "sprinkler heads were sealed",
      "the negative air machines were properly exhausting to the exterior",
    ]);
  });
  it("an inspection saved before the boxes were split still prints its old bullets", () => {
    const bullets = inspectionBullets(
      [
        { item: "decon_unit", result: "ok", note: null },
        { item: "negative_air", result: "ok", note: null },
      ],
      briefing,
      "x",
    );
    expect(bullets.map((b) => b.text)).toEqual([
      "the three-stage decontamination unit was properly constructed with proper signage",
      "1 negative air machine was installed and properly exhausting to the exterior",
    ]);
  });
  it("the replaced boxes are no longer offered", () => {
    expect(itemsFor(briefing)).not.toContain("decon_unit");
    expect(itemsFor(briefing)).not.toContain("negative_air");
  });
});

describe("itemsFor", () => {
  it("shows all 16 boxes with containment and machines", () => {
    expect(itemsFor(briefing)).toEqual([...PRE_WORK_ITEMS]);
    expect(PRE_WORK_ITEMS).toHaveLength(16);
  });
  it("drops containment, decon, signage, sealing and machine boxes when there's no containment", () => {
    const items = itemsFor({ ...briefing, containment: "none", decon: null, negativeAirCount: null, exhaust: null });
    expect(items).toEqual(["tools_staged", "removal_equipment", "hepa_and_water", "workers_ppe", "waste_materials"]);
  });
  it("drops the machine and exhaust boxes when there are no machines", () => {
    const items = itemsFor({ ...briefing, negativeAirCount: 0, exhaust: null });
    expect(items).not.toContain("negative_air_machines");
    expect(items).not.toContain("exhaust");
    expect(items).toContain("seal_vents");
  });
});
