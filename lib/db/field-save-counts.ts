import "server-only";
// Saving a PCM fiber count (air samples step 2). Called only by saveFieldEntry
// (field-save.ts). The tech who took the sample (also after check-out) or the
// firm's reviewer or admin may count; the database's rules decide that again.
// Add-only: a recount is a new count with a reason. Retries are safe: each
// count carries an id made on the phone.

import { readFibers, readFields } from "@/lib/checks/counts";
import { checkShortText } from "@/lib/checks/short-text";
import { isUuid } from "@/lib/checks/uuid";
import { fail, NOT_SAVED_RETRY, type Outcome, type Supabase } from "./field-save-shared";
import type { SampleRequest } from "./field-save-types";

type Req = Extract<SampleRequest, { type: "count-sample" }>;

export async function countSample(supabase: Supabase, firmId: string, r: Req): Promise<Outcome> {
  if (!isUuid(r.countId) || !isUuid(r.sampleId) || !isUuid(r.visitId)) return fail("Something went wrong. Reload the page.", "bad id");
  // A retry after a lost reply: already saved, but only if it's the same count.
  const { data: existing, error: existingError } = await supabase
    .from("sample_counts")
    .select("sample_id, fibers, fields")
    .eq("id", r.countId)
    .maybeSingle();
  if (existingError) return fail(NOT_SAVED_RETRY, existingError.message);
  if (existing) {
    const same = existing.sample_id === r.sampleId && Number(existing.fibers) === Number(r.fibers.trim()) && existing.fields === Number(r.fields.trim());
    return same ? { ok: true } : fail("This count was already saved with other numbers. Reload the page to count it again.", "count id reused");
  }

  // Only samples this person may count are visible here (row-level security).
  const { data: sample, error: sampleError } = await supabase
    .from("air_samples")
    .select("id, method, purpose, stopped_at")
    .eq("firm_id", firmId)
    .eq("id", r.sampleId)
    .eq("visit_id", r.visitId)
    .maybeSingle();
  if (sampleError) return fail(NOT_SAVED_RETRY, sampleError.message);
  if (!sample) return fail("This sample wasn't found. Reload the page.", "sample not found");
  if (sample.method !== "PCM") return fail("TEM samples go to a lab; their counts aren't entered here.", "tem");
  if (sample.purpose !== "blank" && !sample.stopped_at) return fail("Stop the pump before counting the sample.", "running");

  const fibers = readFibers(r.fibers);
  if (!fibers.ok) return fail(fibers.problem, "fibers");
  const fields = readFields(r.fields);
  if (!fields.ok) return fail(fields.problem, "fields");

  const { count: earlier, error: earlierError } = await supabase
    .from("sample_counts")
    .select("id", { count: "exact", head: true })
    .eq("sample_id", sample.id);
  if (earlierError) return fail(NOT_SAVED_RETRY, earlierError.message);
  let reason: string | null = null;
  if ((earlier ?? 0) > 0) {
    if (r.recountReason === null) {
      return fail("This sample already has a count (someone may have just saved one). Say why it's counted again.", "recount without reason");
    }
    const why = checkShortText(r.recountReason, "why it's counted again", 500);
    if (!why.ok) return fail(why.problem, "recount reason");
    reason = why.value;
  }

  const { error } = await supabase.from("sample_counts").insert({
    id: r.countId,
    firm_id: firmId,
    sample_id: sample.id,
    fibers: fibers.fibers,
    fields: fields.fields,
    recount_reason: reason,
  });
  if (error) return fail(NOT_SAVED_RETRY, error.message);
  return { ok: true };
}
