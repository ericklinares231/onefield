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
import { getVisitDetails } from "./visit-details";
import { listJobVisits } from "./visits";
import { clearanceShortfalls } from "./dashboard-shortfalls";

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

/** The states OneField works in, and their time zone. */
const STATE_ZONE: Record<string, string> = { MD: "America/New_York", VA: "America/New_York", DC: "America/New_York" };

/**
 * A visit's day as people say it: its report date from the visit details, or else the
 * check-in day in the job's state's time zone ("Dec 12, 2026"); never the server's clock.
 */
async function visitDay(firmId: string, visitId: string, checkedInAt: string, state: string): Promise<string> {
  const details = (await getVisitDetails(firmId, visitId)).at(-1);
  const short = { month: "short", day: "numeric", year: "numeric" } as const;
  if (details) return new Date(`${details.reportDate}T12:00:00Z`).toLocaleDateString("en-US", { ...short, timeZone: "UTC" });
  const zone = STATE_ZONE[state];
  return zone ? new Date(checkedInAt).toLocaleDateString("en-US", { ...short, timeZone: zone }) : `${new Date(checkedInAt).toLocaleDateString("en-US", { ...short, timeZone: "UTC" })} (UTC)`;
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
    // 23505: two first saves of a new report at once; the other one won.
    if (error.code === "40001" || error.code === "23505") return { ok: false, stale: true, message: "Someone else saved this report in the meantime. Reload to see their changes; your text is still in the box." };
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
export type VisitExclusion = { excluded: boolean; reason: string; by: string; at: string };

/** The newest decision per visit (whether it's left out of the final report). */
export async function listVisitExclusions(firmId: string, jobId: string): Promise<Map<string, VisitExclusion>> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("report_visit_exclusions")
    .select("visit_id, excluded, reason, decided_at, profiles!report_visit_exclusions_decided_by_fkey(email, full_name)")
    .eq("firm_id", firmId)
    .eq("job_id", jobId)
    .order("decided_at");
  if (error) throw new Error(`Could not load which visits are left out: ${error.message}`);
  const out = new Map<string, VisitExclusion>();
  for (const r of data) {
    const p = r.profiles as unknown as { email: string; full_name: string | null } | null;
    out.set(r.visit_id, { excluded: r.excluded, reason: r.reason, at: r.decided_at, by: p?.full_name?.trim() || p?.email || "Someone" });
  }
  return out;
}

/** Leaves a visit out of the final report, or puts it back (office; a new row each time). */
export async function decideVisitExclusion(firmId: string, jobId: string, visitId: string, userId: string, excluded: boolean, reason: string): Promise<{ ok: true } | { ok: false; message: string }> {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("report_visit_exclusions").insert({ firm_id: firmId, job_id: jobId, visit_id: visitId, excluded, reason, decided_by: userId });
  if (error) return { ok: false, message: error.code === "42501" ? "Only the firm's reviewers and admins leave a visit out." : `Not saved: ${error.message}` };
  return { ok: true };
}

/** A visit that keeps the report from being made, or that was left out of it. */
export type SourceVisit = { visitId: string; when: string; who: string; problem: string | null; exclusion: VisitExclusion | null };
/** clearanceMinimum is null when no containment size was recorded on the job (never guessed). */
export type ReportSources = { visits: SignedVisit[]; problems: string[]; clearanceMinimum: number | null; visitNotes: SourceVisit[]; excludedVisitIds: string[]; clearanceShortfalls: string[] };

/**
 * The newest sign-off of every visit of the job, checked against the log as it is now.
 * A visit still open, not signed, or changed since it was signed is a problem, unless the
 * office left it out of the report (with a reason). The report is built only from daily
 * logs as signed. The clearance minimum is the firm's newest, for the largest containment
 * recorded on the visits in the report.
 */
export async function loadReportSources(firmId: string, jobId: string, state: string): Promise<ReportSources> {
  const problems: string[] = [];
  const visits: SignedVisit[] = [];
  const visitNotes: SourceVisit[] = [];
  const excludedVisitIds: string[] = [];
  const signedVisitIds = new Set<string>();
  const exclusions = await listVisitExclusions(firmId, jobId);
  let largest = 0;
  for (const v of await listJobVisits(firmId, jobId)) {
    const when = await visitDay(firmId, v.id, v.checkedInAt, state);
    const exclusion = exclusions.get(v.id) ?? null;
    if (exclusion?.excluded) {
      excludedVisitIds.push(v.id);
      visitNotes.push({ visitId: v.id, when, who: v.who, problem: null, exclusion });
      continue;
    }
    const problem = (text: string) => {
      problems.push(text);
      visitNotes.push({ visitId: v.id, when, who: v.who, problem: text, exclusion });
    };
    if (!v.checkedOutAt) {
      problem(`The visit of ${when} (${v.who}) isn't checked out yet.`);
      continue;
    }
    const [signoffs, now, areas] = await Promise.all([listSignoffs(firmId, v.id), loadDailyLog(firmId, jobId, v.id), listClearanceAreas(firmId, v.id)]);
    const latest = signoffs[0];
    if (!latest) {
      problem(`The daily log of ${when} (${v.who}) isn't signed yet.`);
      continue;
    }
    const date = now?.ok ? now.reportDate : null;
    if (!now?.ok || contentHash({ log: now.log, sheet: now.sheet }) !== latest.contentHash) {
      problem(`The daily log of ${date ? logDate(date) : when} changed after it was signed. Sign it again first.`);
      continue;
    }
    for (const sf of areas.values()) largest = Math.max(largest, sf);
    signedVisitIds.add(v.id);
    visits.push({
      signoffId: latest.id,
      reportDate: now.reportDate,
      content: latest.content,
      signer: { name: latest.signerName, initials: latest.signerInitials, signedAt: latest.signedAt, utcOffsetMinutes: latest.signerUtcOffsetMinutes, signaturePath: latest.signaturePath },
    });
  }
  const versions = await listMinimumVersions(firmId);
  const minimums = versions.at(-1);
  let min: number | null = null;
  if (!minimums) problems.push("The firm has no sampling minimums yet (Sampling minimums page).");
  // The firm's minimum for the largest containment recorded; with no size recorded, its strictest
  // (the pilot firm uses one number for every size: IH, 2026-12-12). Never a lower guess.
  else min = largest > 0 ? clearanceMinimum(largest, minimums) : Math.max(minimums.clearanceUnder1500, minimums.clearanceUnder5000, minimums.clearance5000Up);
  // Each work area judged on its own, as on the visit page (not one total for the job).
  const included = (await listJobVisits(firmId, jobId)).filter((v) => v.checkedOutAt && signedVisitIds.has(v.id));
  const shortfalls = await clearanceShortfalls(firmId, jobId, included.map((v) => ({ id: v.id, checkedInAt: v.checkedInAt, checkedOutAt: v.checkedOutAt })));
  return { visits, problems, clearanceMinimum: min, visitNotes, excludedVisitIds, clearanceShortfalls: shortfalls };
}

/** The signed-in person's titles for the signature block, one per line. */
export async function myReportTitles(userId: string): Promise<string[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("profiles").select("report_titles").eq("id", userId).maybeSingle();
  if (error) throw new Error(`Could not load your titles: ${error.message}`);
  return (data?.report_titles ?? "").split("\n").map((t: string) => t.trim()).filter(Boolean);
}

export async function saveMyReportTitles(userId: string, titles: string[]): Promise<void> {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("profiles").update({ report_titles: titles.join("\n") || null }).eq("id", userId);
  if (error) throw new Error(`Could not save your titles: ${error.message}`);
}

export type FinalSignoff = { id: string; version: number; signedAt: string; signerName: string; signerTitles: string[]; utcOffsetMinutes: number; contentHash: string; content: unknown; signaturePath: string };

/** The report's signed copies, newest first. */
export async function listFinalSignoffs(firmId: string, reportId: string): Promise<FinalSignoff[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("final_report_signoffs")
    .select("id, report_version, signed_at, signer_name, signer_titles, signer_utc_offset_minutes, content_hash, content, signed_by, signature_id")
    .eq("firm_id", firmId)
    .eq("report_id", reportId)
    .order("signed_at", { ascending: false });
  if (error) throw new Error(`Could not load the signed reports: ${error.message}`);
  return data.map((r) => ({
    id: r.id,
    version: r.report_version,
    signedAt: r.signed_at,
    signerName: r.signer_name,
    signerTitles: r.signer_titles ?? [],
    utcOffsetMinutes: r.signer_utc_offset_minutes,
    contentHash: r.content_hash,
    content: r.content,
    // Fixed by the signer and the signature (migration check), like a daily log sign-off.
    signaturePath: `${r.signed_by}/${r.signature_id}.png`,
  }));
}
