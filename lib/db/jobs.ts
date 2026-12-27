import "server-only";
import { isJobType, type JobType } from "@/lib/checks/job-setup";
import { isUuid } from "@/lib/checks/uuid";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type JobStatus = "setup" | "active" | "complete" | "cancelled";

const STATUSES: readonly string[] = ["setup", "active", "complete", "cancelled"];

/** No new field work on a complete or cancelled job. */
export function takesFieldWork(status: JobStatus): boolean {
  return status !== "complete" && status !== "cancelled";
}

export type JobSummary = {
  id: string;
  firmId: string;
  jobType: JobType;
  clientName: string;
  jobNumber: string | null;
  address: string;
  state: string;
  status: JobStatus;
};

export type Job = JobSummary & {
  neshapNoticeDate: string | null;
  doliNoticeDate: string | null;
  permitNumbers: string | null;
  /** Why no notifications or permits are needed (e.g. "Residential"); null = needed. */
  noticesNotNeeded: string | null;
  /** Who last changed Needed / Not needed, and when (set by the database). */
  noticesDecidedBy: string | null;
  noticesDecidedAt: string | null;
  /** Cancelled: why, by whom and when (set by the database); null otherwise. */
  cancelled: { reason: string; by: string; at: string } | null;
};

const SUMMARY_COLUMNS = "id, firm_id, job_type, client_name, job_number, address, state, status";
const JOB_COLUMNS = `${SUMMARY_COLUMNS}, neshap_notice_date, doli_notice_date, permit_numbers, notices_not_needed, notices_decided_at, notices_decider:profiles!jobs_notices_decided_by_fkey(email, full_name), cancel_reason, cancelled_at, canceller:profiles!jobs_cancelled_by_fkey(email, full_name)`;

type JobRow = {
  id: string;
  firm_id: string;
  job_type: string;
  client_name: string;
  job_number: string | null;
  address: string;
  state: string;
  status: string;
  neshap_notice_date?: string | null;
  doli_notice_date?: string | null;
  permit_numbers?: string | null;
  notices_not_needed?: string | null;
  notices_decided_at?: string | null;
  notices_decider?: { email: string; full_name: string | null } | null;
  cancel_reason?: string | null;
  cancelled_at?: string | null;
  canceller?: { email: string; full_name: string | null } | null;
};

function toSummary(row: JobRow): JobSummary {
  if (!isJobType(row.job_type)) {
    throw new Error(`Job ${row.id} has an unknown type`);
  }
  if (!STATUSES.includes(row.status)) {
    throw new Error(`Job ${row.id} has an unknown status`);
  }
  return {
    id: row.id,
    firmId: row.firm_id,
    jobType: row.job_type,
    clientName: row.client_name,
    jobNumber: row.job_number,
    address: row.address,
    state: row.state,
    status: row.status as JobStatus,
  };
}

/** A firm's jobs the signed-in person may see (office: all; techs: assigned). */
export async function listFirmJobs(firmId: string): Promise<JobSummary[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("jobs")
    .select(SUMMARY_COLUMNS)
    .eq("firm_id", firmId)
    .order("created_at", { ascending: false });
  if (error) {
    throw new Error(`Could not load jobs: ${error.message}`);
  }
  return data.map(toSummary);
}

/** Jobs assigned to the signed-in person, across all their firms. */
export async function listMyAssignedJobs(userId: string): Promise<JobSummary[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("job_assignments")
    .select(`jobs(${SUMMARY_COLUMNS})`)
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) {
    throw new Error(`Could not load your jobs: ${error.message}`);
  }
  return data
    .map((row) => row.jobs as unknown as JobRow | null)
    .filter((job): job is JobRow => job !== null)
    .map(toSummary);
}

/** One job, or null if it doesn't exist or the person may not see it. */
export async function getJob(firmId: string, jobId: string): Promise<Job | null> {
  if (!isUuid(jobId)) {
    return null;
  }
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("jobs")
    .select(JOB_COLUMNS)
    .eq("firm_id", firmId)
    .eq("id", jobId)
    .maybeSingle();
  if (error) {
    throw new Error(`Could not load the job: ${error.message}`);
  }
  if (!data) {
    return null;
  }
  const row = data as unknown as JobRow;
  return {
    ...toSummary(row),
    neshapNoticeDate: row.neshap_notice_date ?? null,
    doliNoticeDate: row.doli_notice_date ?? null,
    permitNumbers: row.permit_numbers ?? null,
    noticesNotNeeded: row.notices_not_needed ?? null,
    noticesDecidedAt: row.notices_decided_at ?? null,
    // Someone removed from the firm can't be looked up any more.
    noticesDecidedBy: row.notices_decided_at
      ? row.notices_decider
        ? (row.notices_decider.full_name ?? row.notices_decider.email)
        : "a former team member"
      : null,
    cancelled:
      row.cancel_reason && row.cancelled_at
        ? { reason: row.cancel_reason, at: row.cancelled_at, by: row.canceller ? (row.canceller.full_name ?? row.canceller.email) : "a former team member" }
        : null,
  };
}

export type NewJob = {
  jobType: JobType;
  clientName: string;
  jobNumber: string | null;
  address: string;
  state: string;
};

export async function createJob(firmId: string, job: NewJob): Promise<string> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("jobs")
    .insert({
      firm_id: firmId,
      job_type: job.jobType,
      client_name: job.clientName,
      job_number: job.jobNumber,
      address: job.address,
      state: job.state,
    })
    .select("id")
    .single();
  if (error) {
    throw new Error(`Could not create the job: ${error.message}`);
  }
  return data.id;
}

/** A quick job's material row, checked (see app/firms/[firmId]/jobs/new/quick/actions.ts). */
export type QuickJobRow = {
  workArea: string;
  material: string;
  locations: string | null;
  quantity: number | null;
  unit: "SF" | "LF" | "each" | null;
};

/**
 * Creates a quick job, all or nothing: the job, its rows (labelled quick_job,
 * with the typed line kept as their source, unconfirmed) and the tech, if one
 * was picked.
 */
export async function createQuickJob(
  firmId: string,
  job: NewJob,
  rows: QuickJobRow[],
  line: string,
  assignUserId: string | null,
): Promise<string> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("create_quick_job", {
    p_firm: firmId,
    p_job: {
      job_type: job.jobType,
      client_name: job.clientName,
      job_number: job.jobNumber ?? "",
      address: job.address,
      state: job.state,
    },
    p_materials: rows.map((r) => ({
      work_area: r.workArea,
      material: r.material,
      locations: r.locations,
      quantity: r.quantity,
      unit: r.unit,
      source_detail: line,
    })),
    p_assign: assignUserId,
  });
  if (error) throw new Error(`Could not create the job: ${error.message}`);
  return data as string;
}

export type JobNotices = {
  neshapNoticeDate: string | null;
  doliNoticeDate: string | null;
  permitNumbers: string | null;
  /** Why no notifications or permits are needed; null = needed. */
  noticesNotNeeded: string | null;
};

export async function updateJobNotices(firmId: string, jobId: string, n: JobNotices): Promise<void> {
  await updateJob(firmId, jobId, {
    neshap_notice_date: n.neshapNoticeDate,
    doli_notice_date: n.doliNoticeDate,
    permit_numbers: n.permitNumbers,
    notices_not_needed: n.noticesNotNeeded,
  });
}

export async function setJobStatus(firmId: string, jobId: string, status: Exclude<JobStatus, "cancelled">): Promise<void> {
  await updateJob(firmId, jobId, { status, cancel_reason: null });
}

/** Cancels a job that has field work (it can't be deleted); who and when are set by the database. */
export async function cancelJob(firmId: string, jobId: string, reason: string): Promise<void> {
  await updateJob(firmId, jobId, { status: "cancelled", cancel_reason: reason });
}

async function updateJob(firmId: string, jobId: string, values: Record<string, unknown>) {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("jobs")
    .update(values)
    .eq("firm_id", firmId)
    .eq("id", jobId)
    .select("id");
  if (error) {
    throw new Error(`Could not update the job: ${error.message}`);
  }
  if (data.length !== 1) {
    throw new Error("That job was not found or you can't change it");
  }
}

/**
 * Permanently deletes a job that never happened (admins only; the database
 * enforces it). Its assignments, material list and documents go with it, then
 * the uploaded files are removed from storage. A job with visits is never
 * deleted (the database refuses).
 */
export async function deleteJob(firmId: string, jobId: string): Promise<"deleted" | "has-visits"> {
  if (!isUuid(jobId)) throw new Error("That job was not found");
  const supabase = await createSupabaseServerClient();

  const { data: docs, error: docsError } = await supabase
    .from("job_documents")
    .select("storage_path")
    .eq("firm_id", firmId)
    .eq("job_id", jobId);
  if (docsError) throw new Error(`Could not load the job's documents: ${docsError.message}`);

  const { data, error } = await supabase.from("jobs").delete().eq("firm_id", firmId).eq("id", jobId).select("id");
  // 23503: the job has visits (field work is never deleted).
  if (error?.code === "23503") return "has-visits";
  if (error) throw new Error(`Could not delete the job: ${error.message}`);
  if (data.length !== 1) throw new Error("That job was not found or you can't delete it");

  if (docs.length > 0) {
    const { error: filesError } = await supabase.storage
      .from("job-documents")
      .remove(docs.map((d) => d.storage_path));
    // The job is already gone; leftover files stay private to the firm. Report
    // it in the server log rather than telling the admin the delete failed.
    if (filesError) console.error(`Job ${jobId} deleted but its files were not removed: ${filesError.message}`);
  }
  return "deleted";
}
