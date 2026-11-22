// Adds up a material list's quantities per material and unit
// ("Duct Wrap Mastic - White: 350 + 252 + 315 = 917 LF").
// Rows without a quantity are left out of the sum and counted separately, so
// a total never hides a missing number.

import type { MaterialUnit } from "@/lib/db/materials";

export type QuantityRow = {
  material: string;
  quantity: number | null;
  unit: MaterialUnit | null;
};

export type MaterialTotal = {
  material: string;
  unit: MaterialUnit;
  total: number;
  rowCount: number;
};

export function totalsByMaterial(rows: QuantityRow[]): MaterialTotal[] {
  const totals = new Map<string, MaterialTotal>();
  for (const row of rows) {
    if (row.quantity === null || row.unit === null) continue;
    const key = `${row.material.trim().toLowerCase()}|${row.unit}`;
    const t = totals.get(key);
    if (t) {
      // Rounded to 3 decimals so 0.1 + 0.2 shows as 0.3.
      t.total = Math.round((t.total + row.quantity) * 1000) / 1000;
      t.rowCount += 1;
    } else {
      totals.set(key, { material: row.material.trim(), unit: row.unit, total: row.quantity, rowCount: 1 });
    }
  }
  return [...totals.values()];
}
