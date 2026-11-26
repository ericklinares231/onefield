// A typed quantity and its unit: both or neither, never guessed. "820" + SF
// is 820 SF; "820" with no unit (or a unit with no number) is refused.

export type Unit = "SF" | "LF" | "each";
const UNITS: readonly string[] = ["SF", "LF", "each"];

export type QuantityResult =
  | { ok: true; quantity: number | null; unit: Unit | null }
  | { ok: false; problem: string };

export function readQuantity(typed: string | null, unit: string | null): QuantityResult {
  const t = (typed ?? "").trim().replace(/,/g, "");
  const u = (unit ?? "").trim();
  if (!t && !u) return { ok: true, quantity: null, unit: null };
  if (!t) return { ok: false, problem: "Enter the quantity, or clear the unit." };
  if (!u || !UNITS.includes(u)) return { ok: false, problem: "Pick the unit (SF, LF or each) for the quantity." };
  if (!/^\d+(\.\d+)?$/.test(t) || Number(t) <= 0) return { ok: false, problem: "The quantity must be a number above 0." };
  return { ok: true, quantity: Number(t), unit: u as Unit };
}
