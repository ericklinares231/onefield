// The pre-work inspection checklist (the pilot firm's list, from the items in
// the Test job B daily log). Only items the tech taps are stored, and only
// those become bullets in the daily report: an untapped item says nothing.
// Numbers in a bullet (how many machines) come from the saved briefing.

import type { BriefingAnswers } from "@/lib/checks/briefing";

/** The boxes offered on the phone, in order (2026-11-29: one tap per setup box). */
export const PRE_WORK_ITEMS = [
  "containment_built",
  "poly_and_barriers",
  "decon_units",
  "signage",
  "seal_windows",
  "seal_vents",
  "seal_ducts",
  "seal_light_fixtures",
  "seal_sprinklers",
  "negative_air_machines",
  "exhaust",
  "tools_staged",
  "removal_equipment",
  "hepa_and_water",
  "workers_ppe",
  "waste_materials",
] as const;

/** Replaced 2026-11-29 by separate boxes; still shown on inspections saved before then. */
export const REPLACED_ITEMS = ["decon_unit", "negative_air"] as const;

export type OfferedItem = (typeof PRE_WORK_ITEMS)[number];
export type PreWorkItem = OfferedItem | (typeof REPLACED_ITEMS)[number];
export type ItemResult = "ok" | "problem";

export type TappedItem = { item: PreWorkItem; result: ItemResult; note: string | null };

/** Report order for every item, old and new. */
const REPORT_ORDER: PreWorkItem[] = [
  "containment_built",
  "poly_and_barriers",
  "decon_unit",
  "decon_units",
  "signage",
  "seal_windows",
  "seal_vents",
  "seal_ducts",
  "seal_light_fixtures",
  "seal_sprinklers",
  "negative_air",
  "negative_air_machines",
  "exhaust",
  "tools_staged",
  "removal_equipment",
  "hepa_and_water",
  "workers_ppe",
  "waste_materials",
];

/** What the tech reads on the phone. */
export const ITEM_LABEL: Record<PreWorkItem, string> = {
  containment_built: "Containment built in the work area",
  poly_and_barriers: "Poly on walls and ceiling; critical barriers seal penetrations",
  decon_units: "Decon unit built",
  signage: "Signage posted",
  seal_windows: "Windows sealed",
  seal_vents: "Vents sealed",
  seal_ducts: "Ducts sealed",
  seal_light_fixtures: "Light fixtures sealed",
  seal_sprinklers: "Sprinkler heads sealed",
  negative_air_machines: "Negative air machines installed",
  exhaust: "Negative air exhausting",
  tools_staged: "Tools and equipment staged in the work area",
  removal_equipment: "Removal equipment staged",
  hepa_and_water: "HEPA vacuums and amended water available",
  workers_ppe: "Workers in respirators and protective suits",
  waste_materials: "Waste handling materials available",
  decon_unit: "Decon unit built, with signage",
  negative_air: "Negative air installed and exhausting",
};

const NEEDS_CONTAINMENT: OfferedItem[] = [
  "containment_built",
  "poly_and_barriers",
  "decon_units",
  "signage",
  "seal_windows",
  "seal_vents",
  "seal_ducts",
  "seal_light_fixtures",
  "seal_sprinklers",
];

/** Boxes that apply given today's briefing (no containment: no containment boxes; no machines: no machine boxes). */
export function itemsFor(briefing: BriefingAnswers): OfferedItem[] {
  return PRE_WORK_ITEMS.filter((item) => {
    if (NEEDS_CONTAINMENT.includes(item)) return briefing.containment !== "none";
    if (item === "negative_air_machines" || item === "exhaust") return (briefing.negativeAirCount ?? 0) > 0;
    return true;
  });
}

const RESPIRATOR_WORDS = {
  half_mask_hepa: "half mask respirators",
  full_face_hepa: "full-face respirators",
  papr: "powered air-purifying respirators (PAPR)",
} as const;

function exhaustWhere(b: BriefingAnswers): string {
  return b.exhaust === "exterior" ? "the exterior" : (b.exhaustOther ?? "");
}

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
    case "decon_units":
      return b.decon === "three_stage"
        ? "the three-stage decontamination unit was properly constructed"
        : `the decontamination unit (${b.deconOther}) was in place`;
    case "signage":
      return "warning signage was posted";
    case "seal_windows":
      return "windows were sealed";
    case "seal_vents":
      return "vents were sealed";
    case "seal_ducts":
      return "ducts were sealed";
    case "seal_light_fixtures":
      return "light fixtures were sealed";
    case "seal_sprinklers":
      return "sprinkler heads were sealed";
    case "negative_air": {
      const n = b.negativeAirCount ?? 0;
      return `${n} negative air ${n === 1 ? "machine was" : "machines were"} installed and properly exhausting to ${exhaustWhere(b)}`;
    }
    case "negative_air_machines": {
      const n = b.negativeAirCount ?? 0;
      return `${n} negative air ${n === 1 ? "machine was" : "machines were"} installed`;
    }
    case "exhaust": {
      const n = b.negativeAirCount ?? 0;
      return `the negative air ${n === 1 ? "machine was" : "machines were"} properly exhausting to ${exhaustWhere(b)}`;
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
  return REPORT_ORDER.flatMap((item): Bullet[] => {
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
