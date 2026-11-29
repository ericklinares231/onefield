// "Asbestos type and %" on a material row. Blank means not stated yet (the
// reviewer may need to chase it); "N/A" is a deliberate answer: not
// applicable. Text is always saved exactly as entered; these helpers only
// decide how it is shown. A bare "NA" is NOT treated as N/A: on lab reports
// it usually means "not analyzed", which is a different thing.

export const NOT_APPLICABLE = "N/A";

/** "N/A", "n/a", "n / a", "not applicable" → true. "NA" (not analyzed?) → false. */
export function isNotApplicable(value: string | null): boolean {
  if (value === null) return false;
  return /^(?:n\s*\/\s*a|not\s+applicable)\.?$/i.test(value.trim());
}

/** How a material card shows it: "Asbestos type: N/A" makes clear it's an answer, not a gap. */
export function asbestosTypeText(value: string | null): string | null {
  if (!value) return null;
  return isNotApplicable(value) ? `Asbestos type: ${NOT_APPLICABLE}` : value;
}
