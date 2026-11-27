// A short typed answer (a material, where it is, who approved it): required,
// trimmed, under a limit. Kept exactly as typed otherwise (emoji, #, /, accents
// are fine); report templates escape it.

export const MAX_SHORT_TEXT = 200;

export function checkShortText(
  value: unknown,
  what: string,
  max = MAX_SHORT_TEXT,
): { ok: true; value: string } | { ok: false; problem: string } {
  const t = typeof value === "string" ? value.trim() : "";
  if (!t) return { ok: false, problem: `Enter ${what}.` };
  if ([...t].length > max) return { ok: false, problem: `Keep ${what} under ${max} characters.` };
  return { ok: true, value: t };
}
