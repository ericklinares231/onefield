// Fiber concentration by PCM (NIOSH 7400), worked out from the fibers the IH
// counts, never typed:
//   f/cc = (fibers/fields − blank fibers/blank fields) × 385 / (0.00785 × litres × 1000)
// 385 mm² is the effective filter area and 0.00785 mm² one field. The blank is
// the day's field blanks (their average density). The firm's spreadsheet
// subtracts the blank wrongly; this is the formula in CLAUDE.md.
// Results below 0.01 f/cc are reported as "<0.01"; a blank with no fibers as "NFO".

export const EFFECTIVE_FILTER_AREA_MM2 = 385;
export const FIELD_AREA_MM2 = 0.00785;
/** Re-occupancy / clearance level (COMAR 26.11.21, < 0.01 f/cc by PCM). */
export const CLEARANCE_LIMIT_FCC = 0.01;

export type Count = { fibers: number; fields: number };

function checkCount(c: Count, what: string): void {
  if (!Number.isFinite(c.fibers) || c.fibers < 0 || Math.round(c.fibers * 2) !== c.fibers * 2) {
    throw new Error(`${what}: fibers must be 0 or more, in halves (got ${c.fibers})`);
  }
  if (!Number.isInteger(c.fields) || c.fields <= 0) throw new Error(`${what}: fields counted must be a whole number above 0 (got ${c.fields})`);
}

/** The day's blank density: the average of the field blanks' fibers per field. Never assumed 0. */
export function blankDensity(blanks: Count[]): number {
  if (blanks.length === 0) throw new Error("No field blank counted, so the blank can't be subtracted");
  blanks.forEach((b, i) => checkCount(b, `Field blank ${i + 1}`));
  return blanks.reduce((sum, b) => sum + b.fibers / b.fields, 0) / blanks.length;
}

/** f/cc for one sample, with the blank subtracted. */
export function fibersPerCc(sample: Count, blankFibersPerField: number, litres: number): number {
  checkCount(sample, "Sample");
  if (!Number.isFinite(litres) || litres <= 0) throw new Error(`Air volume must be more than 0 L (got ${litres})`);
  if (!Number.isFinite(blankFibersPerField) || blankFibersPerField < 0) throw new Error("The blank density must be 0 or more");
  return ((sample.fibers / sample.fields - blankFibersPerField) * EFFECTIVE_FILTER_AREA_MM2) / (FIELD_AREA_MM2 * litres * 1000);
}

/** As printed: "<0.01" below the limit, otherwise to 4 decimal places. */
export function resultText(fcc: number): string {
  return fcc < CLEARANCE_LIMIT_FCC ? "<0.01" : fcc.toFixed(4);
}

/** A field blank's result as printed: "NFO" (no fibers observed), or its count. */
export function blankText(c: Count): string {
  checkCount(c, "Field blank");
  return c.fibers === 0 ? "NFO" : `${c.fibers} fibers / ${c.fields} fields`;
}

/** Clearance passes only when every final clearance sample is below 0.01 f/cc. */
export function clearancePasses(results: number[]): boolean {
  if (results.length === 0) throw new Error("No clearance results to judge");
  return results.every((r) => r < CLEARANCE_LIMIT_FCC);
}
