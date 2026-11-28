import "server-only";
// Reading what the firm dashboard shows (office only: admins and reviewers).
// A few batched queries; the database's security rules decide what each
// person can read (failed saves: admins only).
import { isJobType, type JobSetupInput } from "@/lib/checks/job-setup";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isCategory } from "./materials";

export type FirmVisit = {
  id: string;
  jobId: string;
  jobAddress: string;
  techId: string;
  techName: string;
  checkedInAt: string;
  checkedOutAt: string | null;
};

/** Every visit still open, plus every visit checked in since `since` (ISO time). */
export async function listFirmVisits(firmId: string, since: string): Promise<FirmVisit[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("visits")
    .select("id, job_id, user_id, checked_in_at, checked_out_at, jobs(address), profiles(email, full_name)")
    .eq("firm_id", firmId)
    .or(`checked_out_at.is.null,checked_in_at.gte.${since}`)
    .order("checked_in_at");
  if (error) throw new Error(`Could not load the firm's visits: ${error.message}`);
  return data.map((v) => {
    const job = v.jobs as unknown as { address: string } | null;
    const p = v.profiles as unknown as { email: string; full_name: string | null } | null;
    if (!job || !p) throw new Error(`Visit ${v.id} is missing its job or tech`);
    return {
      id: v.id,
      jobId: v.job_id,
      jobAddress: job.address,
      techId: v.user_id,
      techName: p.full_name ?? p.email,
      checkedInAt: v.checked_in_at,
      checkedOutAt: v.checked_out_at,
    };
  });
}

export type JobForSetup = { id: string; address: string; input: JobSetupInput };

/** Every job not yet complete, with what its setup checks need. */
export async function listJobsForSetupChecks(firmId: string): Promise<JobForSetup[]> {
  const supabase = await createSupabaseServerClient();
  const [jobs, people, materials] = await Promise.all([
    supabase
      .from("jobs")
      .select("id, address, job_type, state, neshap_notice_date, doli_notice_date")
      .eq("firm_id", firmId)
      .neq("status", "complete")
      .order("created_at"),
    supabase.from("job_assignments").select("job_id").eq("firm_id", firmId),
    supabase.from("job_materials").select("job_id, category, confirmed_at").eq("firm_id", firmId),
  ]);
  const error = jobs.error ?? people.error ?? materials.error;
  if (error) throw new Error(`Could not load the jobs' setup: ${error.message}`);
  if (!jobs.data || !people.data || !materials.data) throw new Error("The jobs' setup came back empty");
  const assigned = people.data;
  const allMaterials = materials.data;

  return jobs.data.map((j) => {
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
        assignedTechs: assigned.filter((a) => a.job_id === j.id).length,
        materials: rows.map((m) => {
          if (m.category !== null && !isCategory(m.category)) throw new Error(`A material on job ${j.id} has an unknown category`);
          return { category: m.category, confirmed: m.confirmed_at !== null };
        }),
      },
    };
  });
}

/** How many field saves failed since `since` (ISO time). Admins only. */
export async function countFailedSaves(firmId: string, since: string): Promise<number> {
  const supabase = await createSupabaseServerClient();
  const { count, error } = await supabase
    .from("save_attempts")
    .select("id", { count: "exact", head: true })
    .eq("firm_id", firmId)
    .eq("ok", false)
    .gte("tried_at", since);
  if (error) throw new Error(`Could not count failed saves: ${error.message}`);
  if (count === null) throw new Error("The failed-save count came back empty");
  return count;
}
