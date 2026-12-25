// A job's final report in the pilot firm's layout (Test job F's "Asbestos Final
// Report"; Test jobs D and E for a final clearance): letter with the firm's own
// standard paragraphs, the scope table, the description sections Claude drafts
// from the records, air sampling, the final clearance result, the signature
// block, Table I (every sample's result), then every signed daily log and data
// sheet in date order (owner, 2026-12-13). Built only from the signed daily
// logs (what was signed never changes), the job, the firm's wording and the
// facts the office types for the letter (date, recipient, greeting, area).
// Every number comes from the signed data sheets; the description's sentences
// are checked against the records (lib/checks/report-sentences). Anything
// missing is a problem to fix before signing, never a blank or a guess. Pure.

import { checkSentence, type Sentence } from "@/lib/checks/report-sentences";
import { logDate } from "./daily-log";
import { DATA_SHEET_COLUMNS } from "./data-sheet";
import type { SignedContent } from "./signoff";

export type ReportKind = "monitoring" | "clearance";

/** The firm's own wording. Placeholders: {dates} {firm} {short} {client} {area} {address} {ih} {samples} {blanks}. */
export type FirmWording = {
  firmName: string;
  shortName: string;
  contactLine: string;
  monitoring: { re: string; intro: string; responsibilities: string; airSampling: string };
  clearance: { re: string; intro: string; visual: string; sampling: string };
  scopeLeadIn: string;
  /** Printed only when the final clearance passes. */
  resultPass: string;
  states: Record<string, { reoccupancy: string; regulation: string }>;
};

/** What the office (or whoever finishes the report) types for the letter. */
export type LetterFacts = { reportDate: string; recipient: string[]; greeting: string; area: string };

export const AI_SECTIONS = [
  { id: "work_practices", heading: "Removal of Asbestos-Containing Materials (ACMs)" },
  { id: "observations", heading: "Project Monitoring Observations" },
  { id: "final_visual", heading: "Final Visual Inspection" },
] as const;
export type SectionId = (typeof AI_SECTIONS)[number]["id"];
export type Sections = Record<SectionId, Sentence[]>;

/** Who signed a daily log, to print its "Reviewed by" when the log is appended. */
export type LogSigner = { name: string; initials: string; signedAt: string; utcOffsetMinutes: number; signaturePath: string };
export type SignedVisit = { signoffId: string; reportDate: string; content: SignedContent; signer?: LogSigner };
export type ReportRecord = { id: string; date: string; time: string; text: string };

export type FinalReportInput = {
  kind: ReportKind;
  state: string;
  clientName: string;
  address: string;
  wording: FirmWording | null;
  facts: LetterFacts | null;
  scope: { location: string; material: string }[];
  visits: SignedVisit[];
  /** The firm's final clearance minimum for this job (null when the firm has none set: a problem). */
  clearanceMinimum: number | null;
  /** The job's notifications and permits, as recorded on the job (CLAUDE.md: they print on the report). */
  notices?: { neshap: string | null; doli: string | null; permits: string | null; notNeeded: string | null; doliRequired: boolean };
  /** Final clearance shortfalls per work area (the visit page's check); any one stops the clearance letter. */
  clearanceShortfalls?: string[];
  /** The sign-offs the description was drafted from (null: not drafted). */
  draftedFrom?: string[] | null;
  sections: Sections | null;
};

export type CheckedSentence = Sentence & { problems: string[] };
export type Block =
  | { kind: "letterhead"; firmName: string; contactLine: string }
  | { kind: "lines"; lines: string[] }
  | { kind: "heading"; text: string }
  | { kind: "para"; text: string }
  | { kind: "table"; columns: string[]; rows: string[][] }
  | { kind: "section"; id: SectionId; heading: string; sentences: CheckedSentence[] }
  | { kind: "signature" }
  | { kind: "pagebreak" };

/** problems block signing; reviewFlags are for the reviewer to read and decide (they don't block). */
export type FinalReport = { title: string; problems: string[]; reviewFlags: string[]; blocks: Block[]; passes: boolean | null };

/** The visits in date order, as the report appends them. */
export const inDateOrder = (visits: SignedVisit[]) => [...visits].sort((a, b) => a.reportDate.localeCompare(b.reportDate) || a.signoffId.localeCompare(b.signoffId));

/** Every line of every signed daily log, with an id ("D2-5.1": day 2, row 5, line 1) for Claude to name. */
export function reportRecords(visits: SignedVisit[]): ReportRecord[] {
  return inDateOrder(visits).flatMap((v, d) =>
    v.content.log.rows.flatMap((r, i) => r.lines.map((text, j) => ({ id: `D${d + 1}-${i + 1}.${j + 1}`, date: logDate(v.reportDate), time: r.time, text }))),
  );
}

/** The job's own facts, the record Claude names "JOB". */
export function jobRecord(input: Pick<FinalReportInput, "clientName" | "address" | "state" | "scope" | "visits">): string {
  const ihs = [...new Set(input.visits.map((v) => v.content.log.header.find(([k]) => k === "Industrial Hygienist")?.[1]).filter(Boolean))];
  return [
    `Client (abatement contractor): ${input.clientName}`,
    `Site: ${input.address} (${input.state})`,
    `Scope: ${input.scope.map((s) => `${s.location}: ${s.material}`).join("; ")}`,
    `Industrial Hygienist: ${ihs.join(", ")}`,
    `Visit dates: ${inDateOrder(input.visits).map((v) => logDate(v.reportDate)).join("; ")}`,
  ].join("\n");
}

/** Each record id → the text the sentence check reads (date, time and words). */
export function recordTexts(input: Pick<FinalReportInput, "clientName" | "address" | "state" | "scope" | "visits">): Map<string, string> {
  const m = new Map(reportRecords(input.visits).map((r) => [r.id, `${r.date} ${r.time} ${r.text}`]));
  m.set("JOB", jobRecord(input));
  // Each signed data sheet row ("D1-S2": day 1, sample row 2), so a person may write a result
  // the sheet has (e.g. explaining a high area sample). Claude isn't sent these: it never restates results.
  inDateOrder(input.visits).forEach((v, d) =>
    v.content.sheet.rows.forEach((r, i) => m.set(`D${d + 1}-S${i + 1}`, `${logDate(v.reportDate)} ${DATA_SHEET_COLUMNS.map((c, j) => `${c}: ${r[j] ?? ""}`).join("; ")}`)),
  );
  return m;
}

const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
/** 0 to 999 in words ("twenty-four", "one hundred five"). */
export function inWords(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n > 999) throw new Error(`Can't write ${n} in words`);
  if (n < 20) return ONES[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? `-${ONES[n % 10]}` : "");
  return `${ONES[Math.floor(n / 100)]} hundred${n % 100 ? ` ${inWords(n % 100)}` : ""}`;
}
/** "three (3)", as the firm writes counts. */
export const counted = (n: number) => `${inWords(n)} (${n})`;

const sameSet = (a: string[], b: string[]) => a.length === b.length && [...a].sort().join() === [...b].sort().join();

/** "October 29, 2026", or "October 27 to October 29, 2026" over several days. */
function datesText(ymds: string[]): string {
  const long = (ymd: string) => logDate(ymd).replace(/^\w+ /, "");
  const sorted = [...new Set(ymds)].sort();
  if (sorted.length === 0) return "";
  if (sorted.length === 1) return long(sorted[0]);
  const first = long(sorted[0]);
  const last = long(sorted.at(-1)!);
  return sorted[0].slice(0, 4) === sorted.at(-1)!.slice(0, 4) ? `${first.replace(/, \d{4}$/, "")} to ${last}` : `${first} to ${last}`;
}

export function buildFinalReport(input: FinalReportInput): FinalReport {
  const problems: string[] = [];
  const visits = inDateOrder(input.visits);
  if (visits.length === 0) problems.push("No signed daily log yet: the final report is built from the signed daily logs.");
  if (input.scope.length === 0) problems.push("The job's material list is empty: the scope table needs at least one row.");

  // Table I: every sample of every signed data sheet. Columns of a data sheet row: see DATA_SHEET_COLUMNS.
  const samples = visits.flatMap((v) => v.content.sheet.rows.map((r) => ({ date: logDate(v.reportDate).replace(/^\w+ /, ""), id: r[0], location: r[1], type: r[2], result: r[9] })));
  const fc = samples.filter((s) => s.type === "FC");
  // Any other air sample at or over 0.01 f/cc (e.g. outside the containment during abatement) is
  // for the reviewer to read and decide what the report says (owner, 2026-12-13); it doesn't block.
  const reviewFlags = samples
    .filter((s) => s.type !== "FC" && s.type !== "FB" && /^\d+(\.\d+)?$/.test(s.result) && Number(s.result) >= 0.01)
    .map((s) => `Sample ${s.id} (${s.type}, ${s.location}, ${s.date}) was ${s.result} f/cc, at or over 0.01. Decide whether the report should say so.`);
  const blanks = samples.filter((s) => s.type === "FB").length;
  // Notifications and permits that must print but are missing (shown even before the letter is filled in).
  const nt = input.notices;
  if (nt && !nt.notNeeded && !nt.neshap) problems.push("The job has no NESHAP notification date (job page), and the report prints it.");
  if (nt && !nt.notNeeded && !nt.permits?.trim()) problems.push("The job has no permit number (job page), and the report prints it.");
  if (nt && nt.doliRequired && !nt.doli) problems.push("Virginia job with friable material: the DOLI notice date is missing (job page), and the report prints it.");
  let passes: boolean | null = null;
  for (const line of input.clearanceShortfalls ?? []) problems.push(line);
  if (fc.length) {
    const over = fc.filter((s) => !s.result.startsWith("<"));
    const min = input.clearanceMinimum;
    const areaShort = input.clearanceShortfalls ?? [];
    // Per work area, as on the visit page, when that check ran; the job-wide total only as a stand-in.
    passes = input.clearanceShortfalls ? over.length === 0 && areaShort.length === 0 : over.length === 0 && min !== null && fc.length >= min;
    if (min === null) problems.push("The firm has no final clearance minimum set (Sampling minimums page).");
    else if (!input.clearanceShortfalls && fc.length < min) problems.push(`Final clearance: ${fc.length} sample${fc.length === 1 ? "" : "s"}, the firm's minimum is ${min}.`);
    for (const s of over) problems.push(`Final clearance sample ${s.id} is ${s.result} f/cc, not below 0.01: the area doesn't pass, so no clearance letter.`);
  } else if (input.kind === "clearance") problems.push("No final clearance sample (FC) on the signed data sheets.");

  const w = input.wording;
  const f = input.facts;
  if (!w) problems.push("The firm's report wording isn't filled in yet (Report wording, on the home page: admins).");
  if (!f) problems.push("Fill in the letter: report date, who it goes to and the greeting.");
  else {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(f.reportDate)) problems.push("The letter needs a report date.");
    if (f.recipient.filter((l) => l.trim()).length === 0) problems.push("The letter needs who it goes to (name and address lines).");
    if (!f.greeting.trim()) problems.push("The letter needs a greeting (e.g. Dear CRS:).");
    if (!f.area.trim()) problems.push("The letter needs the area (e.g. the residence).");
  }
  const stateWords = w?.states[input.state];
  if (w && !stateWords) problems.push(`The firm's report wording has no sentences for ${input.state} yet (Report wording, on the home page: admins).`);

  const ihs = [...new Set(visits.map((v) => v.content.log.header.find(([k]) => k === "Industrial Hygienist")?.[1] ?? "").filter(Boolean))];
  const values: Record<string, string> = {
    dates: datesText(visits.map((v) => v.reportDate)),
    firm: w?.firmName ?? "",
    short: w?.shortName ?? "",
    client: input.clientName,
    area: f?.area.trim() ?? "",
    address: input.address,
    ih: ihs.join(", "),
    // A final clearance letter counts the clearance samples; a monitoring report, every air sample.
    samples: counted(input.kind === "clearance" ? fc.length : samples.length - blanks),
    blanks: counted(blanks),
  };
  const fill = (template: string, what: string) =>
    template.replace(/\{(\w+)\}/g, (all, key: string) => {
      if (key in values) return values[key];
      problems.push(`The firm's wording for "${what}" has {${key}}, which the app doesn't fill in.`);
      return all;
    });

  const records = recordTexts(input);
  const blocks: Block[] = [];
  if (w && f) {
    const k = input.kind === "monitoring" ? w.monitoring : w.clearance;
    blocks.push(
      { kind: "letterhead", firmName: w.firmName, contactLine: w.contactLine },
      { kind: "lines", lines: [logDate(f.reportDate).replace(/^\w+ /, "")] },
      { kind: "lines", lines: f.recipient.filter((l) => l.trim()) },
      { kind: "para", text: `Re: ${fill(k.re, "Re line")}` },
      { kind: "para", text: f.greeting.trim() },
      { kind: "para", text: fill(k.intro, "first paragraph") },
      { kind: "para", text: fill(w.scopeLeadIn, "before the scope table") },
      { kind: "table", columns: ["Location", "Material"], rows: input.scope.map((s) => [s.location, s.material]) },
    );
    const n = input.notices;
    if (n) {
      const day = (ymd: string) => logDate(ymd).replace(/^\w+ /, "");
      if (n.notNeeded) blocks.push({ kind: "para", text: `Notifications and permits: not required (${n.notNeeded}).` });
      const lines = [
        !n.notNeeded && n.neshap ? `NESHAP notification: ${day(n.neshap)}` : null,
        // DOLI is still printed when required (Virginia friable work), whatever the "not needed" reason.
        n.doli && (!n.notNeeded || n.doliRequired) ? `DOLI notification: ${day(n.doli)}` : null,
        !n.notNeeded && n.permits?.trim() ? `Permit numbers: ${n.permits.trim()}` : null,
      ].filter((l): l is string => l !== null);
      if (lines.length) blocks.push({ kind: "lines", lines });
    }
    if (input.kind === "monitoring") blocks.push({ kind: "para", text: fill(w.monitoring.responsibilities, "responsibilities") });
    for (const s of AI_SECTIONS) {
      const sentences = (input.sections?.[s.id] ?? []).map((x) => ({ ...x, problems: checkSentence(x, records) }));
      // Shown even when empty, so a person can write into it; an empty section doesn't print.
      if (input.sections) blocks.push({ kind: "section", id: s.id, heading: s.heading, sentences });
    }
    if (input.kind === "clearance") blocks.push({ kind: "para", text: fill(w.clearance.visual, "final visual") });
    blocks.push(
      { kind: "heading", text: input.kind === "monitoring" ? "Air Sampling and Analysis for Asbestos Fiber Concentrations" : "Final Clearance Air Sampling" },
      { kind: "para", text: fill(input.kind === "monitoring" ? w.monitoring.airSampling : w.clearance.sampling, "air sampling") },
    );
    if (stateWords) blocks.push({ kind: "para", text: fill(stateWords.reoccupancy, `${input.state} re-occupancy`) });
    if (fc.length) {
      if (input.kind === "monitoring") blocks.push({ kind: "heading", text: "Final Clearance Air Sampling" });
      if (stateWords) blocks.push({ kind: "para", text: fill(stateWords.regulation, `${input.state} regulation`) });
      if (passes) blocks.push({ kind: "para", text: fill(w.resultPass, "passing result") });
    }
    blocks.push(
      { kind: "signature" },
      { kind: "pagebreak" },
      { kind: "heading", text: "TABLE I: PCM Air Sampling Results" },
      { kind: "para", text: input.address },
      { kind: "table", columns: ["Sample Number", "Date", "Type", "Location", "Results (f/cc)"], rows: samples.map((s) => [s.id, s.date, s.type, s.location, s.result]) },
    );
  }
  if (!input.sections) problems.push("The description isn't drafted yet.");
  else if (input.draftedFrom && !sameSet(input.draftedFrom, visits.map((v) => v.signoffId)))
    problems.push("The signed daily logs changed since the description was drafted (a visit was signed again, left out or put back). Redraft the description, so its sentences point at the right records.");
  const bad = blocks.flatMap((b) => (b.kind === "section" ? b.sentences.filter((s) => s.problems.length) : []));
  if (bad.length) problems.push(`${bad.length} sentence${bad.length === 1 ? "" : "s"} in the description ${bad.length === 1 ? "needs" : "need"} fixing (shown in red).`);

  const title = input.kind === "monitoring" ? "Project Monitoring" : "PCM Final Clearance";
  return { title, problems, reviewFlags, blocks, passes };
}
