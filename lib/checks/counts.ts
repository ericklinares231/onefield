// Reading a PCM fiber count as typed: fibers (whole or half, e.g. "8.5") and
// fields counted (default 100 on screen; the counter can change it).

export const DEFAULT_FIELDS = "100";
const MAX_FIBERS = 10000;
const MAX_FIELDS = 1000;

/** Fibers counted: "0", "8", "8.5". Never guessed; blank is not 0. */
export function readFibers(typed: string): { ok: true; fibers: number } | { ok: false; problem: string } {
  const t = typed.trim();
  if (!t) return { ok: false, problem: "Enter the fibers counted (0 if none)." };
  if (/^\d+,\d+$/.test(t)) return { ok: false, problem: `Use a dot for decimals (${t.replace(",", ".")}).` };
  if (!/^\d{1,5}(\.\d)?$/.test(t)) return { ok: false, problem: "Enter the fibers as a number, e.g. 8 or 8.5." };
  const fibers = Number(t);
  if (fibers * 2 !== Math.round(fibers * 2)) return { ok: false, problem: "Fibers are counted in halves: use .0 or .5." };
  if (fibers > MAX_FIBERS) return { ok: false, problem: `${fibers} fibers is more than ${MAX_FIBERS.toLocaleString("en-US")}. Check the number.` };
  return { ok: true, fibers };
}

/** Fields counted: a whole number above 0, e.g. "100". */
export function readFields(typed: string): { ok: true; fields: number } | { ok: false; problem: string } {
  const t = typed.trim();
  if (!t) return { ok: false, problem: "Enter the number of fields counted." };
  if (!/^\d{1,4}$/.test(t)) return { ok: false, problem: "Enter the fields counted as a whole number, e.g. 100." };
  const fields = Number(t);
  if (fields <= 0) return { ok: false, problem: "At least 1 field is counted." };
  if (fields > MAX_FIELDS) return { ok: false, problem: `${fields} fields is more than ${MAX_FIELDS.toLocaleString("en-US")}. Check the number.` };
  return { ok: true, fields };
}
