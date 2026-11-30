import "server-only";
// The worker on a personal or excursion sample (air samples step 4). Called
// only from startSample (field-save-samples.ts). A new worker's name and SSN
// last 4 are checked, encrypted here on the server and saved with the
// worker's initials and match hash in one database call; the same name and
// last 4 on the job again finds the same worker. Values never go into a
// message or the save log.

import { initialsOf, newWorkerLimitProblem, readLast4, readWorkerName } from "@/lib/checks/worker";
import { isUuid } from "@/lib/checks/uuid";
import { encryptField, KEY_ID, WorkerKeyMissing, workerMatchHash } from "@/lib/security/worker-identity";
import { fail, NOT_SAVED_RETRY, type Outcome, type Supabase } from "./field-save-shared";
import type { WorkerPick } from "./field-save-types";

export async function saveWorkerPick(
  supabase: Supabase,
  visit: { id: string; job_id: string },
  pick: WorkerPick | null,
): Promise<{ workerId: string } | Outcome> {
  if (!pick || typeof pick !== "object") return fail("Pick the worker, or add a new one.", "no worker");
  if (!isUuid(pick.workerId)) return fail("Something went wrong. Reload the page.", "bad worker id");

  if (pick.kind === "existing") {
    const { data, error } = await supabase.from("job_workers").select("id").eq("id", pick.workerId).eq("job_id", visit.job_id).maybeSingle();
    if (error) return fail(NOT_SAVED_RETRY, error.message);
    if (!data) return fail("That worker isn't on this job. Reload the page.", "worker not on job");
    return { workerId: data.id as string };
  }
  if (pick.kind !== "new") return fail("Something went wrong. Reload the page.", "bad worker pick");

  const name = readWorkerName(pick.name);
  if (!name.ok) return fail(name.problem, "worker name");
  const last4 = readLast4(pick.last4);
  if (!last4.ok) return fail(last4.problem, "worker last4");
  const initials = initialsOf(name.name);
  if (!initials.ok) return fail(initials.problem, "worker initials");

  let match: string, nameEnc: string, last4Enc: string;
  try {
    match = workerMatchHash(visit.job_id, name.name, last4.last4);
    nameEnc = encryptField(name.name, pick.workerId, "name");
    last4Enc = encryptField(last4.last4, pick.workerId, "last4");
  } catch (e) {
    if (e instanceof WorkerKeyMissing) return fail("Worker details can't be saved right now: the app's setup isn't finished. Tell your office.", "worker key missing");
    return fail(NOT_SAVED_RETRY, "worker encryption failed");
  }

  const { data, error } = await supabase.rpc("add_job_worker", {
    p_worker_id: pick.workerId,
    p_visit_id: visit.id,
    p_initials: initials.initials,
    p_match_hash: match,
    p_name_enc: nameEnc,
    p_last4_enc: last4Enc,
    p_key_id: KEY_ID,
  });
  // The database's message is about rules, never the values (they're encrypted).
  const limit = newWorkerLimitProblem(error?.code);
  if (limit) return fail(limit, "new worker limit");
  if (error) return fail(NOT_SAVED_RETRY, `add worker: ${error.code ?? ""} ${error.message}`.slice(0, 300));
  if (typeof data !== "string" || !isUuid(data)) return fail(NOT_SAVED_RETRY, "add worker: no id");
  return { workerId: data };
}
