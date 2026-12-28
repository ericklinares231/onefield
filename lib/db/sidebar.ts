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

const later = (a: string, b: string | null | undefined) => (b && Date.parse(b) > Date.parse(a) ? b : a);

/** Every job of the firm, with its latest activity: created, a visit, a report save or sign-off. */
export async function listSidebarJobs(firmId: string): Promise<SidebarJob[]> {
  const supabase = await createSupabaseServerClient();
  const since = new Date(Date.now() - RECENT_DAYS * 86_400_000).toISOString();
  const [jobs, visits, reports, logSigns] = await Promise.all([
    supabase.from("jobs").select("id, address, client_name, job_number, job_type, status, created_at", { count: "exact" }).eq("firm_id", firmId),
    supabase.from("visits").select("job_id, checked_in_at, checked_out_at", { count: "exact" }).eq("firm_id", firmId).gte("checked_in_at", since),
    supabase.from("final_reports").select("job_id, updated_at", { count: "exact" }).eq("firm_id", firmId),
    supabase.from("report_signoffs").select("job_id, signed_at", { count: "exact" }).eq("firm_id", firmId).gte("signed_at", since),
  ]);
  const error = jobs.error ?? visits.error ?? reports.error ?? logSigns.error;
  if (error) throw new Error(`Could not load the jobs for the sidebar: ${error.message}`);
  const last = new Map<string, string>();
  const bump = (jobId: string, at: string | null) => last.set(jobId, later(last.get(jobId) ?? at ?? "", at));
  for (const v of complete("visits", visits.data, visits.count)) bump(v.job_id, v.checked_out_at ?? v.checked_in_at);
  for (const r of complete("final reports", reports.data, reports.count)) bump(r.job_id, r.updated_at);
  for (const s of complete("sign-offs", logSigns.data, logSigns.count)) bump(s.job_id, s.signed_at);
  return complete("jobs", jobs.data, jobs.count).map((j) => ({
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

/**
 * One job's parts for the sidebar. A visit is "to sign" when it's checked out with
 * visit details and has no sign-off yet (as on the Dashboard). The final report is "to
 * sign" when its description is written and it was never signed or saved since its
 * newest signed copy; the Dashboard's full check also catches a change in the daily logs.
 */
export async function jobBreakdown(firmId: string, jobId: string): Promise<JobBreakdown> {
  const supabase = await createSupabaseServerClient();
  const visits = await listJobVisits(firmId, jobId);
  const done = visits.filter((v) => v.checkedOutAt !== null).map((v) => v.id);
  const [details, signed, report] = await Promise.all([
    latestDetailsFor(firmId, done),
    signedVisitIds(firmId, done),
    supabase.from("final_reports").select("id, updated_at, sections").eq("firm_id", firmId).eq("job_id", jobId).maybeSingle(),
  ]);
  if (report.error) throw new Error(`Could not load the final report: ${report.error.message}`);
  let reportToSign = false;
  if (report.data?.sections) {
    const newest = await supabase.from("final_report_signoffs").select("signed_at").eq("firm_id", firmId).eq("report_id", report.data.id).order("signed_at", { ascending: false }).limit(1);
    if (newest.error) throw new Error(`Could not load the signed reports: ${newest.error.message}`);
    const at = newest.data[0]?.signed_at as string | undefined;
    reportToSign = !at || Date.parse(report.data.updated_at) > Date.parse(at);
  }
  return {
    visits: visits.map((v) => ({
      id: v.id,
      checkedInAt: v.checkedInAt,
      who: v.who,
      open: v.checkedOutAt === null,
      toSign: v.checkedOutAt !== null && details.has(v.id) && !signed.has(v.id),
    })),
    report: { exists: done.length > 0, toSign: reportToSign },
  };
}
