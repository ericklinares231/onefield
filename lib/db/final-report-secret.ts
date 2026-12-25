import "server-only";
// The only write of a final report, made with the secret key (lib/supabase/secret.ts),
// so a final report is saved only after the server's checks (migration
// 20261225000031). Callers have already checked the session and the job; the database
// function checks the person's access again and keeps every version.
import { createSupabaseSecretClient } from "@/lib/supabase/secret";

export async function writeFinalReport(args: {
  userId: string;
  jobId: string;
  expected: number;
  kind: "draft" | "edit" | "change" | "letter";
  letter: unknown;
  sections: unknown;
  request: string | null;
  basedOn: string[];
}): Promise<{ data: number | null; error: { code: string; message: string } | null }> {
  const { data, error } = await createSupabaseSecretClient().rpc("save_final_report", {
    p_user: args.userId,
    p_job: args.jobId,
    p_expected: args.expected,
    p_kind: args.kind,
    p_letter: args.letter,
    p_sections: args.sections,
    p_request: args.request,
    p_based_on: args.basedOn,
  });
  return { data: (data as number | null) ?? null, error: error ? { code: error.code, message: error.message } : null };
}
