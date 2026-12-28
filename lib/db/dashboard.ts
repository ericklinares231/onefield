import "server-only";
// Reading what the firm dashboard shows (office only: admins and reviewers).
// A few batched queries; the database's security rules decide what each
// person can read (failed saves: admins only).
import { isJobType, type JobSetupInput } from "@/lib/checks/job-setup";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isCategory } from "./materials";
import { mayNeedSigning } from "@/lib/checks/final-sign";

/** Stop loudly if the database returned fewer rows than exist (its row cap). */
export function complete<T>(what: string, data: T[] | null, count: number | null): T[] {
  if (!data || count === null) throw new Error(`Could not load ${what}`);
  if (data.length < count) throw new Error(`Too many ${what} to show at once (${count}); the dashboard needs paging`);
  return data;
}

/** A tech removed from the firm can't be looked up any more; their visits still show. */
export const REMOVED_MEMBER = "A former team member";

export type FirmVisit = {
  id: string;
  jobId: string;
  jobAddress: string;
  techId: string;
  techName: string;
  checkedInAt: string;
  checkedOutAt: string | null;
};

const VISIT_COLUMNS = "id, job_id, user_id, checked_in_at, checked_out_at, jobs(address), profiles(email, full_name)";

type VisitRow = { id: string; job_id: string; user_id: string; checked_in_at: string; checked_out_at: string | null; jobs: unknown; profiles: unknown };

function toFirmVisit(v: VisitRow): FirmVisit {
  const job = v.jobs as { address: string } | null;
  const p = v.profiles as { email: string; full_name: string | null } | null;
  if (!job) throw new Error(`Visit ${v.id} is missing its job`);
  return {
    id: v.id,
    jobId: v.job_id,
    jobAddress: job.address,
    techId: v.user_id,
    techName: p ? (p.full_name ?? p.email) : REMOVED_MEMBER,
    checkedInAt: v.checked_in_at,
    checkedOutAt: v.checked_out_at,
  };
}

/** Every visit still open, plus every visit checked in since `since` (ISO time). */
export async function listFirmVisits(firmId: string, since: string): Promise<FirmVisit[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error, count } = await supabase
    .from("visits")
    .select(VISIT_COLUMNS, { count: "exact" })
    .eq("firm_id", firmId)
    .or(`checked_out_at.is.null,checked_in_at.gte.${since}`)
    .order("checked_in_at");
  if (error) throw new Error(`Could not load the firm's visits: ${error.message}`);
  return complete("visits", data as VisitRow[] | null, count).map(toFirmVisit);
}

/** Every visit checked out since `since` (ISO time), whenever it was checked in. */
export async function listCheckedOutSince(firmId: string, since: string): Promise<FirmVisit[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error, count } = await supabase
    .from("visits")
    .select(VISIT_COLUMNS, { count: "exact" })
    .eq("firm_id", firmId)
    .gte("checked_out_at", since)
    .order("checked_out_at");
  if (error) throw new Error(`Could not load the visits checked out recently: ${error.message}`);
  return complete("visits", data as VisitRow[] | null, count).map(toFirmVisit);
}

export type JobForSetup = { id: string; address: string; input: JobSetupInput };

/** Every job not yet complete, with what its setup checks need. */
export async function listJobsForSetupChecks(firmId: string): Promise<JobForSetup[]> {
  const supabase = await createSupabaseServerClient();
  const jobs = await supabase
    .from("jobs")
    .select("id, address, job_type, state, neshap_notice_date, doli_notice_date, notices_not_needed, permit_numbers", { count: "exact" })
    .eq("firm_id", firmId)
    .not("status", "in", "(complete,cancelled)")
    .order("created_at");
  if (jobs.error) throw new Error(`Could not load the jobs: ${jobs.error.message}`);
  const openJobs = complete("open jobs", jobs.data, jobs.count);

  // Assignments and materials of these jobs only, in chunks, each checked complete.
  const ids = openJobs.map((j) => j.id);
  const assigned: { job_id: string }[] = [];
  const allMaterials: { job_id: string; category: string | null; confirmed_at: string | null }[] = [];
  for (let k = 0; k < ids.length; k += 100) {
    const chunk = ids.slice(k, k + 100);
    const [people, materials] = await Promise.all([
      supabase.from("job_assignments").select("job_id", { count: "exact" }).eq("firm_id", firmId).in("job_id", chunk),
      supabase.from("job_materials").select("job_id, category, confirmed_at", { count: "exact" }).eq("firm_id", firmId).in("job_id", chunk),
    ]);
    const error = people.error ?? materials.error;
    if (error) throw new Error(`Could not load the jobs' setup: ${error.message}`);
    assigned.push(...complete("job assignments", people.data, people.count));
    allMaterials.push(...complete("material rows", materials.data, materials.count));
  }

  return openJobs.map((j) => {
    if (!isJobType(j.job_type)) throw new Error(`Job ${j.id} has an unknown type`);
    const rows = allMaterials.filter((m) => m.job_id === j.id);
    return {
      id: j.id,
      address: j.address,
      input: {
        jobType: j.job_type,
        state: j.state,
        neshapNoticeDate: j.neshap_notice_date,
        doliNoticeDate: j.doli_notice_date,
        noticesNotNeeded: j.notices_not_needed,
        permitNumbers: j.permit_numbers,
        assignedTechs: assigned.filter((a) => a.job_id === j.id).length,
        materials: rows.map((m) => {
          if (m.category !== null && !isCategory(m.category)) throw new Error(`A material on job ${j.id} has an unknown category`);
          return { category: m.category, confirmed: m.confirmed_at !== null };
        }),
      },
    };
  });
}

/** How many field saves failed since `since` (ISO time, by when the server logged them). Admins only. */
export async function countFailedSaves(firmId: string, since: string): Promise<number> {
  const supabase = await createSupabaseServerClient();
  const { count, error } = await supabase
    .from("save_attempts")
    .select("id", { count: "exact", head: true })
    .eq("firm_id", firmId)
    .eq("ok", false)
    .gte("logged_at", since);
  if (error) throw new Error(`Could not count failed saves: ${error.message}`);
  if (count === null) throw new Error("The failed-save count came back empty");
  return count;
}

/** Which of these visits have at least one reviewer sign-off on their daily log. */
export async function signedVisitIds(firmId: string, visitIds: string[]): Promise<Set<string>> {
  if (visitIds.length === 0) return new Set();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("report_signoffs").select("visit_id").eq("firm_id", firmId).in("visit_id", visitIds);
  if (error) throw new Error(`Could not load the daily log sign-offs: ${error.message}`);
  return new Set((data ?? []).map((r) => r.visit_id as string));
}

/** The ids of the firm's cancelled jobs (the Dashboard lists nothing of theirs). */
export async function listCancelledJobIds(firmId: string): Promise<Set<string>> {
  const supabase = await createSupabaseServerClient();
  const { data, error, count } = await supabase.from("jobs").select("id", { count: "exact" }).eq("firm_id", firmId).eq("status", "cancelled");
  if (error) throw new Error(`Could not load the cancelled jobs: ${error.message}`);
  return new Set(complete("cancelled jobs", data, count).map((j) => j.id as string));
}

export type DraftedReportJob = { jobId: string; jobAddress: string; jobType: string; latestHash: string | null };

/**
 * Jobs (not cancelled) whose final report has a description written and may be waiting
 * for a signature (lib/checks/final-sign.ts mayNeedSigning), with the newest signed
 * copy's hash.
 */
export async function listDraftedReportJobs(firmId: string): Promise<DraftedReportJob[]> {
  const supabase = await createSupabaseServerClient();
  const reports = await supabase
    .from("final_reports")
    .select("id, job_id, updated_at, jobs!inner(address, job_type, status)", { count: "exact" })
    .eq("firm_id", firmId)
    .not("sections", "is", null)
    .neq("jobs.status", "cancelled")
    .order("updated_at");
  if (reports.error) throw new Error(`Could not load the final reports: ${reports.error.message}`);
  const rows = complete("final reports", reports.data, reports.count);
  // The newest signed copy of each (hash and time only), in chunks, each checked complete.
  const latest = new Map<string, { hash: string; at: string }>();
  const ids = rows.map((r) => r.id as string);
  for (let k = 0; k < ids.length; k += 100) {
    const { data, error, count } = await supabase
      .from("final_report_signoffs")
      .select("report_id, signed_at, content_hash", { count: "exact" })
      .eq("firm_id", firmId)
      .in("report_id", ids.slice(k, k + 100))
      .order("signed_at");
    if (error) throw new Error(`Could not load the signed reports: ${error.message}`);
    for (const s of complete("signed reports", data, count)) latest.set(s.report_id as string, { hash: s.content_hash as string, at: s.signed_at as string });
  }
  return rows.flatMap((r) => {
    const job = r.jobs as unknown as { address: string; job_type: string; status: string } | null;
    if (!job) throw new Error(`Final report of job ${r.job_id} is missing its job`);
    const signed = latest.get(r.id as string) ?? null;
    if (!mayNeedSigning({ jobComplete: job.status === "complete", updatedAt: r.updated_at as string, latestSignedAt: signed?.at ?? null })) return [];
    return [{ jobId: r.job_id as string, jobAddress: job.address, jobType: job.job_type, latestHash: signed?.hash ?? null }];
  });
}
