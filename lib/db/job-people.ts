import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type AssignedPerson = {
  userId: string;
  email: string;
  name: string | null;
};

/** Who is assigned to a job (office sees everyone; a tech sees only themselves). */
export async function listAssignments(firmId: string, jobId: string): Promise<AssignedPerson[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("job_assignments")
    .select("user_id, profiles!job_assignments_user_id_fkey(email, full_name)")
    .eq("firm_id", firmId)
    .eq("job_id", jobId)
    .order("created_at");
  if (error) {
    throw new Error(`Could not load who is assigned: ${error.message}`);
  }
  return data.map((row) => {
    const profile = row.profiles as unknown as { email: string; full_name: string | null } | null;
    if (!profile) {
      throw new Error(`Assigned person ${row.user_id} has no profile`);
    }
    return { userId: row.user_id, email: profile.email, name: profile.full_name };
  });
}

export async function assignToJob(firmId: string, jobId: string, userId: string): Promise<"assigned" | "already"> {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("job_assignments")
    .insert({ firm_id: firmId, job_id: jobId, user_id: userId });
  if (error) {
    if (error.code === "23505") {
      return "already";
    }
    throw new Error(`Could not assign the tech: ${error.message}`);
  }
  return "assigned";
}

export async function unassignFromJob(firmId: string, jobId: string, userId: string): Promise<void> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("job_assignments")
    .delete()
    .eq("firm_id", firmId)
    .eq("job_id", jobId)
    .eq("user_id", userId)
    .select("user_id");
  if (error) {
    throw new Error(`Could not remove the tech: ${error.message}`);
  }
  if (data.length !== 1) {
    throw new Error("That tech is not assigned to this job");
  }
}
