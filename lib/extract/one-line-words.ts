// The words the one-line reader knows: materials, work areas and job types.
// Plain lists, so the owner can read and extend them. A word that isn't here
// is never guessed at: the office fills it in.

/** Longest phrases first, so "floor tile and mastic" wins over "floor tile". */
export const MATERIALS: { name: string; pattern: RegExp }[] = [
  { name: "Floor tile and mastic", pattern: /\b(?:vinyl\s+)?(?:floor\s+tiles?|vft|vat)\s+(?:and|&)\s+mastic\b/i },
  { name: "Floor tile", pattern: /\b(?:vinyl\s+)?floor\s+tiles?\b|\bvft\b|\bvat\b/i },
  { name: "Floor mastic", pattern: /\b(?:floor|carpet)\s+mastic\b/i },
  { name: "Duct mastic", pattern: /\bduct\s+(?:wrap\s+)?mastic\b/i },
  { name: "Duct wrap", pattern: /\bduct\s+wrap\b/i },
  { name: "Dot mastic", pattern: /\b(?:glue|adhesive|mastic)\s+dots?\b|\bdot\s+mastic\b/i },
  { name: "Baseboard mastic", pattern: /\b(?:baseboard|cove\s*base)\s+(?:mastic|adhesive)\b/i },
  { name: "Ceiling tile", pattern: /\bceiling\s+tiles?\b/i },
  { name: "Ceiling texture", pattern: /\b(?:popcorn|acoustic(?:al)?|textured?)\s+ceilings?\b|\bceiling\s+texture\b/i },
  { name: "Pipe insulation", pattern: /\bpipe\s+(?:insulation|wrap|lagging|fittings?)\b|\btsi\b/i },
  { name: "Boiler insulation", pattern: /\bboiler\s+(?:insulation|wrap|lagging)\b/i },
  { name: "Window glazing", pattern: /\b(?:window\s+)?glazing(?:\s+compound)?\b/i },
  { name: "Joint compound", pattern: /\b(?:drywall\s+)?joint\s+compound\b/i },
  { name: "Cement board", pattern: /\btransite\b|\bcement\s+(?:board|siding|panels?|pipe)\b/i },
  { name: "Roofing", pattern: /\broof(?:ing)?\s+(?:felt|shingles?|tar|flashing|mastic|cement)\b|\broofing\b/i },
  { name: "Fireproofing", pattern: /\b(?:spray[- ]on\s+)?fireproofing\b/i },
  { name: "Sheet flooring", pattern: /\blinoleum\b|\bsheet\s+(?:vinyl|flooring)\b/i },
  { name: "Vermiculite", pattern: /\bvermiculite\b/i },
  { name: "Fire doors", pattern: /\bfire\s+doors?\b/i },
  { name: "Gaskets", pattern: /\bgaskets?\b/i },
  { name: "Stucco", pattern: /\bstucco\b/i },
  { name: "Plaster", pattern: /\bplaster\b/i },
  { name: "Siding", pattern: /\bsiding\b/i },
  { name: "Caulk", pattern: /\bcaulk(?:ing)?\b/i },
  { name: "Drywall", pattern: /\bdrywall\b|\bsheetrock\b|\bgypsum\s+board\b/i },
  { name: "Mastic", pattern: /\bmastic\b/i },
];

/** Materials that say nothing about the job type (they come up in mold jobs too). */
export const EITHER_TYPE = new Set(["Drywall", "Plaster", "Ceiling tile"]);

export const ASBESTOS_WORDS = /\b(?:asbestos|acm|pacm|abatement|neshap)\b/i;
export const MOLD_WORDS = /\b(?:mold|mould|fungal|fungus|spores?|water\s+damage)\b/i;

const ORDINALS: Record<string, string> = {
  first: "1st", second: "2nd", third: "3rd", fourth: "4th", fifth: "5th",
  sixth: "6th", seventh: "7th", eighth: "8th", ninth: "9th", tenth: "10th",
};

/** A work area named in some words ("on the 4th floor" → "4th floor"), or null. */
export function workAreaIn(text: string): string | null {
  const numbered = /\b(\d{1,2})(st|nd|rd|th)\s+(?:floor|fl\.?)(?=\W|$)/i.exec(text);
  if (numbered) return `${numbered[1]}${numbered[2].toLowerCase()} floor`;
  const spelled = /\b(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)\s+floor\b/i.exec(text);
  if (spelled) return `${ORDINALS[spelled[1].toLowerCase()]} floor`;
  if (/\bground\s+floor\b/i.test(text)) return "Ground floor";
  if (/\b(?:basement|cellar)\b/i.test(text)) return "Basement";
  if (/\battic\b/i.test(text)) return "Attic";
  if (/\bcrawl\s?space\b/i.test(text)) return "Crawlspace";
  if (/\bgarage\b/i.test(text)) return "Garage";
  if (/\broof(?:top)?\b/i.test(text)) return "Roof";
  if (/\b(?:exterior|outside|outdoors?|facade)\b/i.test(text)) return "Exterior";
  return null;
}

/**
 * Words typed right before a material that describe it ("brown baseboard mastic",
 * "9x9 floor tile"): colors, shades and tile sizes. They stay with that material,
 * never in the previous material's location.
 */
export const DESCRIBER =
  /^(?:black|white|gr[ae]y|brown|tan|beige|cream|ivory|green|yellow|red|blue|orange|pink|purple|silver|gold|dark|light|off-white|\d{1,2}\s*[x×]\s*\d{1,2}(?:\s*(?:in|inch|"))?)$/i;
