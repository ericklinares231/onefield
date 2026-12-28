import "server-only";
// What the desktop sidebar shows (office: admins and reviewers): every job with its
// latest activity, and, for the job that's open, its visits and final report with
// what's waiting for a signature. Read with the signed-in person's own client: the
// database's security rules decide what they can see.
import { isAsbestosJob, isJobType } from "@/lib/checks/job-setup";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { complete, signedVisitIds } from "./dashboard";
import { latestDetailsFor } from "./visit-details";
import { listJobVisits } from "./visits";

/** Activity older than this doesn't change a job's group (it's "Older" either way). */
const RECENT_DAYS = 31;

/** asbestos: the job has a final report in OneField (mold reports come later). */
export type SidebarJob = { id: string; address: string; clientName: string; jobNumber: string | null; closed: boolean; asbestos: boolean; lastActivity: string };

/** Closed (complete or cancelled) jobs shown: the newest this many (the Jobs page lists them all). */
const CLOSED_SHOWN = 200;

const later = (a: string, b: string | null | undefined) => (b && Date.parse(b) > Date.parse(a) ? b : a);

/**
 * The firm's open jobs and its newest closed ones, with their latest activity: created,
 * a visit, a report save or a daily log sign-off (activity in the last month only: older
 * is "Older" either way).
 */
export async function listSidebarJobs(firmId: string): Promise<SidebarJob[]> {
  const supabase = await createSupabaseServerClient();
  const since = new Date(Date.now() - RECENT_DAYS * 86_400_000).toISOString();
  const columns = "id, address, client_name, job_number, job_type, status, created_at";
  const [open, closed, visits, reports, logSigns] = await Promise.all([
    supabase.from("jobs").select(columns, { count: "exact" }).eq("firm_id", firmId).not("status", "in", "(complete,cancelled)"),
    supabase.from("jobs").select(columns).eq("firm_id", firmId).in("status", ["complete", "cancelled"]).order("created_at", { ascending: false }).limit(CLOSED_SHOWN),
    supabase.from("visits").select("job_id, checked_in_at, checked_out_at", { count: "exact" }).eq("firm_id", firmId).gte("checked_in_at", since),
    supabase.from("final_reports").select("job_id, updated_at", { count: "exact" }).eq("firm_id", firmId).gte("updated_at", since),
    supabase.from("report_signoffs").select("job_id, signed_at", { count: "exact" }).eq("firm_id", firmId).gte("signed_at", since),
  ]);
  const error = open.error ?? closed.error ?? visits.error ?? reports.error ?? logSigns.error;
  if (error) throw new Error(`Could not load the jobs for the sidebar: ${error.message}`);
  const last = new Map<string, string>();
  const bump = (jobId: string, at: string | null) => {
    if (at) last.set(jobId, later(last.get(jobId) ?? at, at));
  };
  for (const v of complete("visits", visits.data, visits.count)) bump(v.job_id, v.checked_out_at ?? v.checked_in_at);
  for (const r of complete("final reports", reports.data, reports.count)) bump(r.job_id, r.updated_at);
  for (const s of complete("sign-offs", logSigns.data, logSigns.count)) bump(s.job_id, s.signed_at);
  return [...complete("open jobs", open.data, open.count), ...(closed.data ?? [])].map((j) => ({
    id: j.id,
    address: j.address,
    clientName: j.client_name,
    jobNumber: j.job_number,
    closed: j.status === "complete" || j.status === "cancelled",
    asbestos: isJobType(j.job_type) && isAsbestosJob(j.job_type),
    lastActivity: later(j.created_at, last.get(j.id)),
  }));
}

export type SidebarVisit = { id: string; checkedInAt: string; who: string; open: boolean; toSign: boolean };
export type JobBreakdown = { visits: SidebarVisit[]; report: { exists: boolean; toSign: boolean } };

/** What the final report's "to sign" check needs (lib/checks/final-sign.ts); null: no description written. */
export type ReportFacts = { jobComplete: boolean; updatedAt: string; latestSignedAt: string | null; latestHash: string | null } | null;

/**
 * One job's parts for the sidebar: its visits, each "to sign" when checked out with
 * visit details and no sign-off yet (as on the Dashboard), and the facts for the final
 * report's check. A cancelled job has nothing to sign (the Dashboard lists nothing of it).
 */
export async function jobBreakdown(firmId: string, jobId: string): Promise<{ visits: SidebarVisit[]; reportExists: boolean; report: ReportFacts }> {
  const supabase = await createSupabaseServerClient();
  const [visits, job] = await Promise.all([
    listJobVisits(firmId, jobId),
    supabase.from("jobs").select("status").eq("firm_id", firmId).eq("id", jobId).maybeSingle(),
  ]);
  if (job.error) throw new Error(`Could not load the job: ${job.error.message}`);
  const cancelled = job.data?.status === "cancelled";
  const done = visits.filter((v) => v.checkedOutAt !== null).map((v) => v.id);
  const [details, signed, report] = await Promise.all([
    latestDetailsFor(firmId, done),
    signedVisitIds(firmId, done),
    supabase.from("final_reports").select("id, updated_at, sections").eq("firm_id", firmId).eq("job_id", jobId).maybeSingle(),
  ]);
  if (report.error) throw new Error(`Could not load the final report: ${report.error.message}`);
  let facts: ReportFacts = null;
  if (report.data?.sections && !cancelled) {
    const newest = await supabase.from("final_report_signoffs").select("signed_at, content_hash").eq("firm_id", firmId).eq("report_id", report.data.id).order("signed_at", { ascending: false }).limit(1);
    if (newest.error) throw new Error(`Could not load the signed reports: ${newest.error.message}`);
    const n = newest.data[0];
    facts = { jobComplete: job.data?.status === "complete", updatedAt: report.data.updated_at, latestSignedAt: n?.signed_at ?? null, latestHash: n?.content_hash ?? null };
  }
  return {
    visits: visits.map((v) => ({
      id: v.id,
      checkedInAt: v.checkedInAt,
      who: v.who,
      open: v.checkedOutAt === null,
      toSign: !cancelled && v.checkedOutAt !== null && details.has(v.id) && !signed.has(v.id),
    })),
    reportExists: done.length > 0,
    report: facts,
  };
}
