"use server";
// Saving the final report: Claude's draft, the letter, a person's edit of a
// section, and a change asked of Claude (shown first, kept only on "Keep").
// Every action checks the session and the job (the office, or a tech on the
// job) first; the database checks it again and keeps every version.

import { revalidatePath } from "next/cache";
import { changeSection, draftSections } from "@/lib/ai/final-report-draft";
import { checkSentence, editedSentences, type Sentence } from "@/lib/checks/report-sentences";
import { claimAiRequest, decideVisitExclusion, saveFinalReport } from "@/lib/db/final-reports";
import { requireFirmRole } from "@/lib/db/memberships";
import { isUuid } from "@/lib/checks/uuid";
import { AI_SECTIONS, jobRecord, type LetterFacts, reportRecords, type SectionId, type Sections } from "@/lib/reports/final-report";
import { loadReportContext, requireReportJob } from "./context";

export type ActionResult = { ok: true } | { ok: false; message: string; stale?: boolean };
export type Proposal = { ok: true; sentences: (Sentence & { problems: string[] })[]; note: string } | { ok: false; message: string };

const isSection = (x: unknown): x is SectionId => AI_SECTIONS.some((s) => s.id === x);
const LIMIT = "You've reached the hourly limit for OneField drafting (20 an hour each, 60 for the firm). Edit the text yourself, or try again later.";
// Checked before asking Claude, so a save that would be refused never spends a request.
const STALE = "The report was saved by someone (or another tab) since this page opened. Reload, then try again.";
const AI_DOWN = "OneField couldn't answer just now. Try again in a minute; nothing was changed.";
const path = (firmId: string, jobId: string) => `/firms/${firmId}/jobs/${jobId}/report`;
const emptySections = (): Sections => Object.fromEntries(AI_SECTIONS.map((s) => [s.id, []])) as unknown as Sections;

/** Claude drafts (or redrafts) every section from the signed daily logs. Replaces the description; the old one stays in the history. */
export async function draftReport(firmId: string, jobId: string, expected: number): Promise<ActionResult> {
  const ctx = await loadReportContext(firmId, jobId);
  if (ctx.sourceProblems.length || ctx.input.visits.length === 0) return { ok: false, message: "Fix the problems listed at the top first: the draft is made from the signed daily logs." };
  if ((ctx.stored?.version ?? 0) !== expected) return { ok: false, stale: true, message: STALE };
  if (!(await claimAiRequest(jobId, "final_report_draft"))) return { ok: false, message: LIMIT };
  let sections: Sections;
  try {
    sections = await draftSections(jobRecord(ctx.input), reportRecords(ctx.input.visits));
  } catch (e) {
    console.error("Final report draft failed:", e instanceof Error ? e.message : "unknown error");
    return { ok: false, message: AI_DOWN };
  }
  const r = await saveFinalReport(ctx.userId, jobId, expected, "draft", ctx.stored?.letter ?? null, sections, ctx.input.visits.map((v) => v.signoffId));
  if (!r.ok) return r;
  revalidatePath(path(firmId, jobId));
  return { ok: true };
}

/** The letter's date, recipient lines, greeting and area. */
export async function saveLetter(firmId: string, jobId: string, expected: number, letter: LetterFacts): Promise<ActionResult> {
  const ctx = await loadReportContext(firmId, jobId);
  const clean: LetterFacts = {
    reportDate: String(letter.reportDate ?? "").trim(),
    recipient: String((letter.recipient ?? []).join("\n")).split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, 8),
    greeting: String(letter.greeting ?? "").trim(),
    area: String(letter.area ?? "").trim(),
  };
  if (clean.reportDate && !/^\d{4}-\d{2}-\d{2}$/.test(clean.reportDate)) return { ok: false, message: "Pick the report date." };
  if ([clean.greeting, clean.area, ...clean.recipient].some((t) => t.length > 200)) return { ok: false, message: "Each line is at most 200 characters." };
  const r = await saveFinalReport(ctx.userId, jobId, expected, "letter", clean, ctx.stored?.sections ?? null, ctx.stored?.basedOn ?? []);
  if (!r.ok) return r;
  revalidatePath(path(firmId, jobId));
  return { ok: true };
}

/** A person's own text for one section. Unchanged sentences keep Claude's sources; changed ones are the person's. */
export async function saveSectionText(firmId: string, jobId: string, expected: number, section: SectionId, text: string): Promise<ActionResult> {
  if (!isSection(section)) return { ok: false, message: "Something went wrong. Reload the page." };
  if (String(text).length > 8000) return { ok: false, message: "A section is at most 8,000 characters." };
  const ctx = await loadReportContext(firmId, jobId);
  const sections = { ...(ctx.stored?.sections ?? emptySections()) };
  sections[section] = editedSentences(String(text), sections[section] ?? []);
  const r = await saveFinalReport(ctx.userId, jobId, expected, "edit", ctx.stored?.letter ?? null, sections, ctx.stored?.basedOn ?? []);
  if (!r.ok) return r;
  revalidatePath(path(firmId, jobId));
  return { ok: true };
}

/** Asks Claude to change one section as the person typed; nothing is saved until they keep it. */
export async function askClaude(firmId: string, jobId: string, section: SectionId, request: string, expected: number): Promise<Proposal> {
  if (!isSection(section)) return { ok: false, message: "Something went wrong. Reload the page." };
  const ask = String(request ?? "").trim();
  if (!ask) return { ok: false, message: "Type what you'd like changed." };
  if (ask.length > 1000) return { ok: false, message: "Keep the request under 1,000 characters." };
  const ctx = await loadReportContext(firmId, jobId);
  if (!ctx.stored?.sections) return { ok: false, message: "Draft the description first." };
  if (ctx.stored.version !== expected) return { ok: false, message: STALE };
  if (!(await claimAiRequest(jobId, "final_report_change"))) return { ok: false, message: LIMIT };
  try {
    const out = await changeSection(section, ctx.stored.sections[section] ?? [], ask, jobRecord(ctx.input), reportRecords(ctx.input.visits));
    return { ok: true, note: out.note, sentences: out.sentences.map((s) => ({ ...s, problems: checkSentence(s, ctx.records) })) };
  } catch (e) {
    console.error("Final report change failed:", e instanceof Error ? e.message : "unknown error");
    return { ok: false, message: AI_DOWN };
  }
}

/** Keeps a change Claude proposed (the person saw it first). */
export async function keepChange(firmId: string, jobId: string, expected: number, section: SectionId, request: string, sentences: Sentence[]): Promise<ActionResult> {
  if (!isSection(section) || !Array.isArray(sentences) || sentences.length > 80) return { ok: false, message: "Something went wrong. Reload the page." };
  const ctx = await loadReportContext(firmId, jobId);
  // What the browser sends back is checked again: a sentence counts as a person's (no sources)
  // only if it is word for word one already there; sources are kept only if they're records of this job.
  const norm = (t: string) => t.replace(/\s+/g, " ").trim();
  const people = new Set((ctx.stored?.sections?.[section] ?? []).filter((s) => s.sources === null).map((s) => norm(s.text)));
  const clean: Sentence[] = sentences
    .map((s) => {
      const text = norm(String(s?.text ?? "")).slice(0, 1000);
      const sources = Array.isArray(s?.sources) ? s.sources.map(String).filter((id) => ctx.records.has(id)).slice(0, 30) : null;
      return { text, sources: sources === null && !people.has(text) ? [] : sources };
    })
    .filter((s) => s.text);
  const sections = { ...(ctx.stored?.sections ?? emptySections()) };
  sections[section] = clean;
  const r = await saveFinalReport(ctx.userId, jobId, expected, "change", ctx.stored?.letter ?? null, sections, ctx.stored?.basedOn ?? [], String(request).trim().slice(0, 1000));
  if (!r.ok) return r;
  revalidatePath(path(firmId, jobId));
  return { ok: true };
}

/** Leaves a visit out of the final report, or puts it back, with a reason (reviewers and admins). The visit itself never changes. */
export async function decideVisit(firmId: string, jobId: string, visitId: string, excluded: boolean, reason: string): Promise<ActionResult> {
  const { userId } = await requireReportJob(firmId, jobId);
  await requireFirmRole(userId, firmId, ["admin", "reviewer"]);
  const why = String(reason ?? "").trim();
  if (!isUuid(visitId)) return { ok: false, message: "Something went wrong. Reload the page." };
  if (why.length < 3 || why.length > 300) return { ok: false, message: "Give a reason (3 to 300 characters), e.g. \"Trip cancelled, no work done\"." };
  const r = await decideVisitExclusion(firmId, jobId, visitId, userId, excluded === true, why);
  if (!r.ok) return r;
  revalidatePath(path(firmId, jobId));
  return { ok: true };
}
