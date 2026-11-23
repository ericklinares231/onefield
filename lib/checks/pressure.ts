// Containment pressure from the manometer, in inches of water column (in. w.c.).
// Passes at -0.020 or more negative; anything less negative is flagged.
// "No manometer on site" is its own answer, never a pass and never a guess.

/** The pass line, in thousandths of an inch: -0.020 in. w.c. */
const PASS_AT_THOUSANDTHS = -20;

export type ManometerAnswer = { reading: number } | { noManometer: true };

export type PressureResult =
  | { status: "pass"; reading: number }
  | { status: "fail"; reading: number }
  | { status: "no-manometer" };

/** Pass or fail for a stored answer. Worked in whole thousandths so -0.020 is exactly the line. */
export function checkPressure(answer: ManometerAnswer): PressureResult {
  if ("noManometer" in answer) return { status: "no-manometer" };
  const { reading } = answer;
  if (!Number.isFinite(reading)) throw new Error(`Manometer reading is not a number (got ${reading})`);
  const thousandths = Math.round(reading * 1000);
  return thousandths <= PASS_AT_THOUSANDTHS ? { status: "pass", reading } : { status: "fail", reading };
}

export type TypedReading =
  | { ok: true; reading: number; looksPositive: boolean }
  | { ok: false; problem: string };

/**
 * Reads a manometer value as typed on the phone ("-0.022", "-.022").
 * Up to 3 decimals, between -9.999 and 9.999. Never adds a missing minus sign:
 * a positive number is kept as typed (it fails) and marked so the screen can
 * ask "did you mean negative?" before saving.
 */
export function readTypedManometer(typed: string): TypedReading {
  const text = typed.trim();
  if (!text) return { ok: false, problem: "Enter the manometer reading, or tap \"No manometer on site\"." };
  if (!/^[-+]?(\d(\.\d{0,3})?|\.\d{1,3})$/.test(text)) {
    return { ok: false, problem: "Enter the reading in inches of water column, like -0.022 (up to 3 decimals)." };
  }
  const reading = Number(text);
  if (!Number.isFinite(reading)) return { ok: false, problem: "That reading couldn't be read. Try again." };
  return { ok: true, reading, looksPositive: reading > 0 };
}

/** -0.022 → "-0.022 in. w.c." */
export function formatReading(reading: number): string {
  return `${reading.toFixed(3)} in. w.c.`;
}
