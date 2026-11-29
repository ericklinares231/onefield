// Pieces both scope screens share: one pick for today's scope, the hint
// under a list row, and starting from the last scope for this work area.
import { carriedMaterialIds, type ListRow, sameArea } from "@/lib/checks/scope";
import type { ScopeItemRecord } from "@/lib/db/visit-scope";
import { NO_REMOVAL_YET, type Removal } from "./removal-picker";

/** One thing being removed today, before it's saved. */
export type Pick = { itemId: string; materialId: string | null; typedMaterial: string | null; typedLocation: string | null; removal: Removal };

export type CarriedScope = { id: string; at: string; items: (ScopeItemRecord & { addedMaterialId: string | null })[] };

/** "below carpet in Suite 210 · 820 SF · not confirmed yet" (the work area only when it isn't this one). */
export function rowHint(r: ListRow, workArea?: string): string {
  const parts = [r.locations, r.quantity !== null && r.unit !== null ? `${r.quantity.toLocaleString("en-US")} ${r.unit}` : null];
  if (!r.workArea) parts.push("no work area yet");
  else if (!workArea || !sameArea(r.workArea, workArea)) parts.push(r.workArea);
  if (!r.confirmed) parts.push(r.source === "tech_entered" ? "entered by tech" : "not confirmed yet");
  return parts.filter(Boolean).join(" · ");
}

/** Yesterday's picks, with the same removal method, for the tech to check. */
export function carriedPicks(carried: CarriedScope, rows: ListRow[]): Pick[] {
  return carriedMaterialIds(carried.items, rows).map((id) => {
    const from = carried.items.find((i) => i.materialId === id || i.addedMaterialId === id);
    return {
      itemId: crypto.randomUUID(),
      materialId: id,
      typedMaterial: null,
      typedLocation: null,
      removal: from ? { method: from.removalMethod, other: from.removalOther ?? "" } : NO_REMOVAL_YET,
    };
  });
}
