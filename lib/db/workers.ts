import "server-only";
// Reading a job's personal-sample workers (number and initials: no identity),
// and revealing their names and SSN last 4 to a reviewer or admin. Every
// reveal is logged first; if the log can't be written, nothing is shown.

import { isUuid } from "@/lib/checks/uuid";
import { workerLabel } from "@/lib/checks/worker";
import { decryptField } from "@/lib/security/worker-identity";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { REMOVED_MEMBER } from "./dashboard";

export type JobWorker = { id: string; number: number; initials: string; identityDeletedAt: string | null };

/** A job's workers, by number. */
export async function listJobWorkers(firmId: string, jobId: string): Promise<JobWorker[]> {
  if (!isUuid(jobId)) return [];
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("job_workers")
    .select("id, number, initials, identity_deleted_at")
    .eq("firm_id", firmId)
    .eq("job_id", jobId)
    .order("number");
  if (error) throw new Error(`Could not load the job's workers: ${error.message}`);
  return data.map((r) => ({ id: r.id as string, number: r.number as number, initials: r.initials as string, identityDeletedAt: r.identity_deleted_at as string | null }));
}

export type WorkerIdentity = { workerId: string; name: string; last4: string } | { workerId: string; unreadable: true };

/**
 * Names and SSN last 4 of these workers, for a reviewer or admin (the caller
 * checks the role; the database checks it again). Logs one view per worker
 * before anything is read. Workers whose identity was deleted are left out.
 */
export async function revealWorkerIdentities(firmId: string, workerIds: string[]): Promise<WorkerIdentity[]> {
  const ids = [...new Set(workerIds.filter(isUuid))];
  if (ids.length === 0) return [];
  const supabase = await createSupabaseServerClient();
  const { error: logError } = await supabase.from("worker_identity_views").insert(ids.map((worker_id) => ({ firm_id: firmId, worker_id })));
  if (logError) throw new Error(`The view couldn't be logged, so nothing is shown: ${logError.message}`);
  const { data, error } = await supabase
    .from("job_worker_identities")
    .select("worker_id, name_enc, last4_enc")
    .eq("firm_id", firmId)
    .in("worker_id", ids);
  if (error) throw new Error(`Could not load the worker details: ${error.message}`);
  // One unreadable identity never hides the others.
  return data.map((r) => {
    const workerId = r.worker_id as string;
    try {
      return { workerId, name: decryptField(r.name_enc as string, workerId, "name"), last4: decryptField(r.last4_enc as string, workerId, "last4") };
    } catch {
      return { workerId, unreadable: true as const };
    }
  });
}

type Person = { email: string; full_name: string | null } | null;
const nameOf = (p: Person) => (p ? (p.full_name ?? p.email) : REMOVED_MEMBER);

export type IdentityView = { id: string; viewedAt: string; by: string; worker: string; jobAddress: string };

/** The newest views of worker identities (admins). */
export async function listIdentityViews(firmId: string, limit = 100): Promise<IdentityView[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("worker_identity_views")
    .select("id, viewed_at, profiles(email, full_name), job_workers(number, initials, jobs(address))")
    .eq("firm_id", firmId)
    .order("viewed_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`Could not load the view log: ${error.message}`);
  return data.map((r) => {
    const w = r.job_workers as unknown as { number: number; initials: string; jobs: { address: string } | null } | null;
    return {
      id: r.id as string,
      viewedAt: r.viewed_at as string,
      by: nameOf(r.profiles as unknown as Person),
      worker: w ? workerLabel(w) : "Unknown worker",
      jobAddress: w?.jobs?.address ?? "",
    };
  });
}

export type DataRule = { id: string; deleteAfterMonths: number | null; savedAt: string; by: string };

/** Every version of the firm's deletion schedule, oldest first (none: keep). */
export async function listDataRules(firmId: string): Promise<DataRule[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("worker_data_rules")
    .select("id, delete_after_months, saved_at, profiles(email, full_name)")
    .eq("firm_id", firmId)
    .order("saved_at");
  if (error) throw new Error(`Could not load the deletion schedule: ${error.message}`);
  return data.map((r) => ({
    id: r.id as string,
    deleteAfterMonths: r.delete_after_months as number | null,
    savedAt: r.saved_at as string,
    by: nameOf(r.profiles as unknown as Person),
  }));
}

/** An admin sets the schedule (months after a job is complete; null = keep). */
export async function addDataRule(firmId: string, deleteAfterMonths: number | null): Promise<void> {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("worker_data_rules").insert({ firm_id: firmId, delete_after_months: deleteAfterMonths });
  if (error) throw new Error(`Could not save the deletion schedule: ${error.message}`);
}
