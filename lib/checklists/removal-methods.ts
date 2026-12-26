// How a material is being removed today: a fixed list for now (to confirm with
// the pilot firm's IH), plus "Other" with a few words. The codes match the
// database's own list (migrations 0010 and 20261225000034).

export const REMOVAL_METHODS = [
  "wet_scrape",
  "mastic_remover_buffer",
  "chipping_hammer",
  "remove_whole",
  "glove_bag",
  "cut_sections",
  "other",
] as const;
export type RemovalMethod = (typeof REMOVAL_METHODS)[number];

export const REMOVAL_LABEL: Record<RemovalMethod, string> = {
  wet_scrape: "Wet scraping, hand tools",
  mastic_remover_buffer: "Mastic remover + floor buffer",
  chipping_hammer: "Chipping hammer",
  remove_whole: "Removed whole (intact pieces)",
  glove_bag: "Glove bag",
  cut_sections: "Cut out in sections, hand tools (drywall, plaster)",
  other: "Other",
};

export function isRemovalMethod(v: unknown): v is RemovalMethod {
  return typeof v === "string" && (REMOVAL_METHODS as readonly string[]).includes(v);
}

/** The words for a method: the label, or the tech's own words for "Other". */
export function describeRemoval(method: RemovalMethod, other: string | null): string {
  return method === "other" ? (other ?? "Other") : REMOVAL_LABEL[method];
}
