// Whether a job needs notifications and permits. "Needed" is the default; "not
// needed" always comes with a reason the reviewer can see (e.g. a residential
// job). Reads the job page's form; never guesses a reason.

export const RESIDENTIAL = "Residential";

export type NoticesProblem = "pick" | "reason" | "too-long" | "use-residential";
export type NoticesChoice = { notNeeded: string | null } | { problem: NoticesProblem };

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
  // "Residential" means something (no DOLI), so it only comes from its own button.
  if (/^residential\b/i.test(other)) return { problem: "use-residential" };
  if (other.length > 200) return { problem: "too-long" };
  return { notNeeded: other };
}

export const NOTICES_PROBLEM_TEXT: Record<NoticesProblem, string> = {
  pick: "Choose whether this job needs notifications.",
  reason: "Say why this job doesn't need notifications: Residential, or type the reason.",
  "too-long": "Keep the reason under 200 characters.",
  "use-residential": "For a residential job, tap Residential instead of typing it.",
};
