// A typed quantity and its unit: both or neither, never guessed. "820" + SF
// is 820 SF; "1,360" is 1360 (commas only as thousands separators). Anything
// that could mean two things ("820,5": 820.5 or 8205?) is refused, like the
// manometer box refuses a decimal comma. Units are picked with buttons, never
// typed into the box.

export type Unit = "SF" | "LF" | "each";
const UNITS: readonly string[] = ["SF", "LF", "each"];

/** Bigger than any single material quantity on a job; a typo guard, not a rule. */
export const MAX_QUANTITY = 1_000_000;

export type QuantityResult =
  | { ok: true; quantity: number | null; unit: Unit | null }
  | { ok: false; problem: string };

const PLAIN = /^\d+(\.\d{1,2})?$/; // 820, 820.5
const GROUPED = /^\d{1,3}(,\d{3})+(\.\d{1,2})?$/; // 1,360 or 12,500.25

export function readQuantity(typed: string | null, unit: string | null): QuantityResult {
  const t = (typed ?? "").trim();
  const u = (unit ?? "").trim();
  if (!t && !u) return { ok: true, quantity: null, unit: null };
  if (!t) return { ok: false, problem: "Enter the quantity, or clear the unit." };
  if (!PLAIN.test(t) && !GROUPED.test(t)) {
    if (/[a-z]/i.test(t)) return { ok: false, problem: "Type only the number; tap SF, LF or each for the unit." };
    if (t.startsWith("-")) return { ok: false, problem: "The quantity must be a number above 0." };
    return { ok: false, problem: "Type the quantity as a plain number, like 820 or 1,360 (up to 2 decimals)." };
  }
  const quantity = Number(t.replace(/,/g, ""));
  if (!(quantity > 0)) return { ok: false, problem: "The quantity must be a number above 0." };
  if (quantity > MAX_QUANTITY) return { ok: false, problem: `That's over ${MAX_QUANTITY.toLocaleString("en-US")}. Check the number.` };
  if (!u || !UNITS.includes(u)) return { ok: false, problem: "Tap the unit (SF, LF or each) for the quantity." };
  return { ok: true, quantity, unit: u as Unit };
}
