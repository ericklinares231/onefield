// "Asbestos type and %" on a material row. Blank means not stated yet (the
// reviewer may need to chase it); "N/A" is a deliberate answer: not
// applicable. However N/A is typed, it is saved the same way.

export const NOT_APPLICABLE = "N/A";

/** "N/A", "n/a", "NA", "n / a", "not applicable" → true. */
export function isNotApplicable(value: string | null): boolean {
  if (value === null) return false;
  return /^(?:n\s*\/?\s*a|not\s+applicable)\.?$/i.test(value.trim());
}

/** What to save: "N/A" for any way of writing it, the typed text otherwise, null when blank. */
export function normalizeAsbestosType(value: string | null): string | null {
  const t = (value ?? "").trim();
  if (!t) return null;
  return isNotApplicable(t) ? NOT_APPLICABLE : t;
}

/** How a material card shows it: "Asbestos type: N/A" makes clear it's an answer, not a gap. */
export function asbestosTypeText(value: string | null): string | null {
  if (!value) return null;
  return isNotApplicable(value) ? `Asbestos type: ${NOT_APPLICABLE}` : value;
}
