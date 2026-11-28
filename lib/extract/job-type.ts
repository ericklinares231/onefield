// Which job type a line or a document's title points to. One rule for quick
// job and for uploaded documents. Copies what the words say; when they don't
// settle it, returns null and the office picks.

import type { JobType } from "@/lib/checks/job-setup";

/** "Final clearance" / "clearance air": the job is a clearance, not monitoring. */
const CLEARANCE_WORDS = /\bclearance\b/i;
const MONITORING_WORDS = /\bmonitoring\b/i;

export function jobTypeFrom(text: string, words: { asbestos: boolean; mold: boolean }, state: string | null): JobType | null {
  const { asbestos, mold } = words;
  if (mold && !asbestos) return "mold_assessment";
  if (!asbestos || mold) return null;
  const clearance = CLEARANCE_WORDS.test(text);
  // "monitoring through final clearance": both words, so the office picks.
  if (clearance && MONITORING_WORDS.test(text)) return null;
  if (!clearance) return "asbestos_monitoring";
  // A clearance type is tied to its state; any other state, the office picks.
  if (state === "VA") return "asbestos_clearance_va";
  if (state === "MD") return "asbestos_clearance_md";
  return null;
}
