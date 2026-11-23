// The pre-work inspection checklist (the pilot firm's list, from the items in
// the Test job B daily log). Only items the tech taps are stored, and only
// those become bullets in the daily report: an untapped item says nothing.
// Numbers in a bullet (how many machines) come from the saved briefing.

import type { BriefingAnswers } from "@/lib/checks/briefing";

export const PRE_WORK_ITEMS = [
  "containment_built",
  "poly_and_barriers",
  "decon_unit",
  "negative_air",
  "tools_staged",
  "removal_equipment",
  "hepa_and_water",
  "workers_ppe",
  "waste_materials",
] as const;
export type PreWorkItem = (typeof PRE_WORK_ITEMS)[number];
export type ItemResult = "ok" | "problem";

export type TappedItem = { item: PreWorkItem; result: ItemResult; note: string | null };

/** What the tech reads on the phone. */
export const ITEM_LABEL: Record<PreWorkItem, string> = {
  containment_built: "Containment built in the work area",
  poly_and_barriers: "Poly on walls and ceiling; critical barriers seal penetrations",
  decon_unit: "Decon unit built, with signage",
  negative_air: "Negative air installed and exhausting",
  tools_staged: "Tools and equipment staged in the work area",
  removal_equipment: "Removal equipment staged",
  hepa_and_water: "HEPA vacuums and amended water available",
  workers_ppe: "Workers in respirators and protective suits",
  waste_materials: "Waste handling materials available",
};

/** Items that apply given today's briefing (no containment: no containment items). */
export function itemsFor(briefing: BriefingAnswers): PreWorkItem[] {
  return PRE_WORK_ITEMS.filter((item) => {
    if (item === "containment_built" || item === "poly_and_barriers" || item === "decon_unit") {
      return briefing.containment !== "none";
    }
    if (item === "negative_air") return (briefing.negativeAirCount ?? 0) > 0;
    return true;
  });
}

const RESPIRATOR_WORDS = {
  half_mask_hepa: "half mask respirators",
  full_face_hepa: "full-face respirators",
  papr: "powered air-purifying respirators (PAPR)",
} as const;

function okSentence(item: PreWorkItem, b: BriefingAnswers, workArea: string): string {
  switch (item) {
    case "containment_built":
      return `containment had been constructed within the ${workArea} work area`;
    case "poly_and_barriers":
      return "poly sheeting covered the walls and ceiling, and critical barriers had been installed to seal penetrations within the work area";
    case "decon_unit":
      return b.decon === "three_stage"
        ? "the three-stage decontamination unit was properly constructed with proper signage"
        : `the decontamination unit (${b.deconOther}) was in place with proper signage`;
    case "negative_air": {
      const n = b.negativeAirCount ?? 0;
      const where = b.exhaust === "exterior" ? "the exterior" : b.exhaustOther;
      return `${n} negative air ${n === 1 ? "machine was" : "machines were"} installed and properly exhausting to ${where}`;
    }
    case "tools_staged":
      return "tools and equipment needed for abatement were staged within the work area";
    case "removal_equipment":
      return "removal equipment was staged";
    case "hepa_and_water":
      return "HEPA vacuums and amended water were available for use during removal activities";
    case "workers_ppe":
      return `workers were prepared with ${RESPIRATOR_WORDS[b.respirator]}${b.fullBodySuits ? " and full body protective suits" : ""}`;
    case "waste_materials":
      return "waste handling materials were available for collection and removal of generated waste";
  }
}

export type Bullet = { item: PreWorkItem; text: string; problem: boolean };

/**
 * Report bullets, in checklist order, from tapped items only. The tech's note
 * is added in their own words; a problem shows the item and the note.
 */
export function inspectionBullets(tapped: TappedItem[], briefing: BriefingAnswers, workArea: string): Bullet[] {
  const byItem = new Map(tapped.map((t) => [t.item, t]));
  return PRE_WORK_ITEMS.flatMap((item): Bullet[] => {
    const t = byItem.get(item);
    if (!t) return [];
    const note = t.note?.trim() || null;
    if (t.result === "problem") {
      if (!note) throw new Error(`Checklist item "${item}" is marked as a problem with no note`);
      return [{ item, text: `${ITEM_LABEL[item]}: problem noted: ${note}`, problem: true }];
    }
    const sentence = okSentence(item, briefing, workArea);
    return [{ item, text: note ? `${sentence} (${note})` : sentence, problem: false }];
  });
}
