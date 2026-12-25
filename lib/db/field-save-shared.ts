import "server-only";
// Pieces shared by the field save handlers (field-save-visit, -briefing,
// -inspection). Only saveFieldEntry in field-save.ts calls the handlers.

import { checkLaterTime, checkTapTime, TIME_PROBLEM_TEXT } from "@/lib/checks/tap-time";
import { isUuid } from "@/lib/checks/uuid";
import type { createSupabaseServerClient } from "@/lib/supabase/server";
import type { EnteredLater } from "./field-save-types";

export type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;

/** What a handler returns: the message for the tech, and the detail for the save log. */
export type Outcome = { ok: true } | { ok: false; message: string; detail: string };

export const fail = (message: string, detail = message): Outcome => ({ ok: false, message, detail });

export const NOT_SAVED_RETRY = "Not saved. Tap to retry.";

const MAX_REASON = 500;

/** The signed-in person's own visit in this firm, or null. */
export async function loadMyVisit(supabase: Supabase, firmId: string, visitId: string, userId: string) {
  if (!isUuid(visitId)) return null;
  const { data, error } = await supabase
    .from("visits")
    .select("id, job_id, checked_in_at, checked_out_at")
    .eq("firm_id", firmId)
    .eq("id", visitId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(`Could not load the visit: ${error.message}`);
  return data;
}

/** Their own visit, still open; or the message to show. */
export async function loadMyOpenVisit(supabase: Supabase, firmId: string, visitId: string, userId: string) {
  const visit = await loadMyVisit(supabase, firmId, visitId, userId);
  if (!visit) return fail("This visit wasn't found. Reload the page.", "visit not found");
  if (visit.checked_out_at) return fail("You've checked out of this visit, so it can't take new entries.", "visit closed");
  return visit;
}

/**
 * The time an entry happened: the live tap, or a time typed afterwards with
 * a reason (never before check-in, never in the future).
 */
export function entryTime(
  tappedAt: string,
  enteredLater: EnteredLater | null,
  checkedInMs: number,
): { at: Date; laterReason: string | null } | Extract<Outcome, { ok: false }> {
  if (enteredLater) {
    const laterReason = enteredLater.reason.trim().slice(0, MAX_REASON);
    if (!laterReason) return { ok: false, message: "Say why this is being added later.", detail: "no reason" };
    const t = checkLaterTime(enteredLater.at, Date.now(), checkedInMs);
    if ("problem" in t) return { ok: false, message: TIME_PROBLEM_TEXT[t.problem], detail: t.problem };
    return { at: t.at, laterReason };
  }
  const t = checkTapTime(tappedAt, Date.now());
  if ("problem" in t) return { ok: false, message: TIME_PROBLEM_TEXT[t.problem], detail: t.problem };
  return { at: t.at, laterReason: null };
}

/**
 * A retry after a lost reply counts as saved only if what was saved says the same as
 * what the person sends now (compared on what they typed or picked). If they changed
 * it in between, the change is refused with this message, never silently dropped
 * (code review 2026-12-14): the record is add-only, so a correction is a new entry.
 */
export const CHANGED_AFTER_SAVE =
  "This was already saved before your change, so your change wasn't saved. Reload the page to see what was saved, then add a new entry for the change.";

const norm = (v: unknown): string | number | boolean | null => {
  if (v === undefined || v === null) return null;
  if (typeof v === "string") {
    const t = v.trim();
    if (t === "") return null;
    // Numbers as typed may carry a "+" or end in "." ("+0.025", "0."): compared as numbers.
    const n = Number(t.replace(/^\+/, "").replace(/\.$/, ""));
    return /^[+-]?(\d+\.?\d*|\.\d+)$/.test(t) && Number.isFinite(n) ? n : t.replace(/\s+/g, " ");
  }
  if (typeof v === "number" || typeof v === "boolean") return v;
  return String(v);
};

/** Saved row vs. the new request, field by field (numbers as numbers, blanks as null). */
export function sameAsSaved(saved: Record<string, unknown>, sent: Record<string, unknown>): boolean {
  return Object.keys(sent).every((k) => norm(saved[k]) === norm(sent[k]));
}

/** "ok" when the retry matches the saved row; otherwise the change-refused message. */
export const retryOutcome = (saved: Record<string, unknown>, sent: Record<string, unknown>, what: string): Outcome =>
  sameAsSaved(saved, sent) ? { ok: true } : fail(CHANGED_AFTER_SAVE, `${what} changed after it was saved`);
