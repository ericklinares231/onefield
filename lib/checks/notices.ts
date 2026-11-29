// Whether a job needs notifications and permits. "Needed" is the default; "not
// needed" always comes with a reason the reviewer can see (e.g. a residential
// job). Reads the job page's form; never guesses a reason.

export const RESIDENTIAL = "Residential";

export type NoticesChoice = { notNeeded: string | null } | { problem: "pick" | "reason" | "too-long" };

/**
 * needed: "yes" or "no"; reason: "residential" or "other"; other: the typed
 * reason when "other" is picked.
 */
export function readNoticesChoice(input: { needed: string; reason: string; other: string }): NoticesChoice {
  if (input.needed === "yes") return { notNeeded: null };
  if (input.needed !== "no") return { problem: "pick" };
  if (input.reason === "residential") return { notNeeded: RESIDENTIAL };
  if (input.reason !== "other") return { problem: "reason" };
  const other = input.other.trim().replace(/\s+/g, " ").replace(/[.\s]+$/, "");
  if (!other) return { problem: "reason" };
  if (other.length > 200) return { problem: "too-long" };
  return { notNeeded: other };
}

export const NOTICES_PROBLEM_TEXT: Record<"pick" | "reason" | "too-long", string> = {
  pick: "Choose whether this job needs notifications.",
  reason: "Say why this job doesn't need notifications: Residential, or type the reason.",
  "too-long": "Keep the reason under 200 characters.",
};
