import "server-only";
// Reading and saving a job's final report, the firm's report wording, and the
// signed daily logs the report is built from, with the signed-in person's own
// client (row-level security: the firm's office, or the techs assigned to the
// job; wording is written by admins). Every save of a report goes through the
// database function save_final_report: a new version each time, never an
// overwrite, refused if someone else saved in between.

import { clearanceMinimum } from "@/lib/checks/minimums";
import { logDate } from "@/lib/reports/daily-log";
import type { FirmWording, LetterFacts, Sections, SignedVisit } from "@/lib/reports/final-report";
import { storedWording } from "@/lib/reports/firm-wording";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { loadDailyLog } from "./daily-log";
import { listMinimumVersions } from "./minimums";
import { listClearanceAreas } from "./samples";
import { contentHash, listSignoffs } from "./signoffs";
import { listJobVisits } from "./visits";

export async function getFirmWording(firmId: string): Promise<{ wording: FirmWording | null; raw: unknown; updatedAt: string | null }> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("firm_report_wording").select("wording, updated_at").eq("firm_id", firmId).maybeSingle();
  if (error) throw new Error(`Could not load the report wording: ${error.message}`);
  return { wording: storedWording(data?.wording ?? null), raw: data?.wording ?? null, updatedAt: data?.updated_at ?? null };
}

export async function saveFirmWording(firmId: string, userId: string, wording: FirmWording): Promise<void> {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("firm_report_wording").upsert({ firm_id: firmId, wording, updated_by: userId }, { onConflict: "firm_id" });
  if (error) throw new Error(`Could not save the report wording: ${error.message}`);
}

export type StoredReport = { id: string; version: number; letter: LetterFacts | null; sections: Sections | null; basedOn: string[]; updatedAt: string; by: string };

export async function getFinalReport(firmId: string, jobId: string): Promise<StoredReport | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("final_reports")
    .select("id, version, letter, sections, based_on, updated_at, profiles!final_reports_updated_by_fkey(email, full_name)")
    .eq("firm_id", firmId)
    .eq("job_id", jobId)
    .maybeSingle();
  if (error) throw new Error(`Could not load the final report: ${error.message}`);
  if (!data) return null;
  const p = data.profiles as unknown as { email: string; full_name: string | null } | null;
  return {
    id: data.id,
    version: data.version,
    letter: (data.letter as LetterFacts | null) ?? null,
    sections: (data.sections as Sections | null) ?? null,
    basedOn: data.based_on ?? [],
    updatedAt: data.updated_at,
    by: p?.full_name?.trim() || p?.email || "Someone",
  };
}

export type SaveKind = "draft" | "edit" | "change" | "letter";
export type SaveResult = { ok: true; version: number } | { ok: false; stale: boolean; message: string };

export async function saveFinalReport(
  jobId: string,
  expected: number,
  kind: SaveKind,
  letter: LetterFacts | null,
  sections: Sections | null,
  basedOn: string[],
  request: string | null = null,
): Promise<SaveResult> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("save_final_report", {
    p_job: jobId,
    p_expected: expected,
    p_kind: kind,
    p_letter: letter,
    p_sections: sections,
    p_request: request,
    p_based_on: basedOn,
  });
  if (error) {
    if (error.code === "40001") return { ok: false, stale: true, message: "Someone else saved this report in the meantime. Reload to see their changes; your text is still in the box." };
    if (error.code === "42501") return { ok: false, stale: false, message: "Only the office and the techs on this job edit its report." };
    return { ok: false, stale: false, message: `Not saved: ${error.message}` };
  }
  return { ok: true, version: data as number };
}

/** Notes one request to Claude; false when the hourly limit is reached. */
export async function claimAiRequest(jobId: string, purpose: "final_report_draft" | "final_report_change"): Promise<boolean> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("claim_ai_request", { p_job: jobId, p_purpose: purpose });
  if (error) throw new Error(`Could not check the drafting limit: ${error.message}`);
  return data === true;
}

export type ReportVersion = { version: number; kind: SaveKind; request: string | null; savedAt: string; by: string };

/** Every saved version, newest first. */
export async function listReportVersions(firmId: string, reportId: string): Promise<ReportVersion[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("final_report_versions")
    .select("version, kind, request, saved_at, profiles!final_report_versions_saved_by_fkey(email, full_name)")
    .eq("firm_id", firmId)
    .eq("report_id", reportId)
    .order("version", { ascending: false });
  if (error) throw new Error(`Could not load the report's history: ${error.message}`);
  return data.map((r) => {
    const p = r.profiles as unknown as { email: string; full_name: string | null } | null;
    return { version: r.version, kind: r.kind as SaveKind, request: r.request, savedAt: r.saved_at, by: p?.full_name?.trim() || p?.email || "Someone" };
  });
}

/** clearanceMinimum is null when no containment size was recorded on the job (never guessed). */
export type ReportSources = { visits: SignedVisit[]; problems: string[]; clearanceMinimum: number | null };

/**
 * The newest sign-off of every visit of the job, checked against the log as it is now.
 * A visit still open, not signed, or changed since it was signed is a problem: the
 * report is built only from daily logs as signed. The clearance minimum is the firm's
 * newest, for the largest containment recorded on the job.
 */
export async function loadReportSources(firmId: string, jobId: string): Promise<ReportSources> {
  const problems: string[] = [];
  const visits: SignedVisit[] = [];
  let largest = 0;
  for (const v of await listJobVisits(firmId, jobId)) {
    const when = new Date(v.checkedInAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
    if (!v.checkedOutAt) {
      problems.push(`The visit of ${when} (${v.who}) isn't checked out yet.`);
      continue;
    }
    const [signoffs, now, areas] = await Promise.all([listSignoffs(firmId, v.id), loadDailyLog(firmId, jobId, v.id), listClearanceAreas(firmId, v.id)]);
    for (const sf of areas.values()) largest = Math.max(largest, sf);
    const latest = signoffs[0];
    if (!latest) {
      problems.push(`The daily log of ${when} (${v.who}) isn't signed yet.`);
      continue;
    }
    const date = now?.ok ? now.reportDate : null;
    if (!now?.ok || contentHash({ log: now.log, sheet: now.sheet }) !== latest.contentHash) {
      problems.push(`The daily log of ${date ? logDate(date) : when} changed after it was signed. Sign it again first.`);
      continue;
    }
    visits.push({ signoffId: latest.id, reportDate: now.reportDate, content: latest.content });
  }
  const versions = await listMinimumVersions(firmId);
  const minimums = versions.at(-1);
  let min: number | null = null;
  if (!minimums) problems.push("The firm has no sampling minimums yet (Sampling minimums page).");
  else if (largest > 0) min = clearanceMinimum(largest, minimums);
  return { visits, problems, clearanceMinimum: min };
}
