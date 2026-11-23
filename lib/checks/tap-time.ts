// Checks the time a phone says something happened. The phone's clock is used
// (so a save retried later keeps the real time), but an obviously wrong clock
// is refused rather than quietly accepted.

/** How far ahead of the server a phone's clock may be. */
const FUTURE_SLACK_MS = 2 * 60 * 1000;
/** A tap older than this can't be a live tap; it must be "entered later". */
const MAX_TAP_AGE_MS = 36 * 60 * 60 * 1000;

export type TimeProblem = "bad-time" | "future" | "too-old" | "before-check-in";

/** A live tap: the time the button was pressed. */
export function checkTapTime(iso: string, nowMs: number): { at: Date } | { problem: TimeProblem } {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return { problem: "bad-time" };
  if (t > nowMs + FUTURE_SLACK_MS) return { problem: "future" };
  if (t < nowMs - MAX_TAP_AGE_MS) return { problem: "too-old" };
  return { at: new Date(t) };
}

/** A time typed in afterwards: not in the future and not before check-in. */
export function checkLaterTime(
  iso: string,
  nowMs: number,
  checkedInMs: number,
): { at: Date } | { problem: TimeProblem } {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return { problem: "bad-time" };
  if (t > nowMs + FUTURE_SLACK_MS) return { problem: "future" };
  if (t < checkedInMs) return { problem: "before-check-in" };
  return { at: new Date(t) };
}

export const TIME_PROBLEM_TEXT: Record<TimeProblem, string> = {
  "bad-time": "That time couldn't be read. Try again.",
  future: "That time is in the future. Check your phone's clock and try again.",
  "too-old": "That tap is too old to save as live. Add it as \"This happened earlier\" with a reason.",
  "before-check-in": "That time is before you checked in. Check the time and try again.",
};
