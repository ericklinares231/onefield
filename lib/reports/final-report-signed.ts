// What a signed final report freezes (owner, 2026-12-13): the report exactly as
// it reads (every block, each description sentence with its records), the
// daily logs and data sheets it appends as they were signed (with who signed
// each), the visits left out and why, and the firm name for the letterhead.
// The signer is stored beside it. Pure.

import type { Sentence } from "@/lib/checks/report-sentences";
import type { Block, FinalReport, FinalReportInput, ReportKind, SignedVisit } from "./final-report";
import { inDateOrder } from "./final-report";

/** The blocks as printed: a description sentence keeps its text and records, never its check results (a signed copy has none). */
export type SignedBlock = Exclude<Block, { kind: "section" }> | { kind: "section"; id: string; heading: string; sentences: Sentence[] };

export type LeftOut = { when: string; who: string; reason: string; by: string; at: string };

export type SignedFinalReport = {
  kind: ReportKind;
  title: string;
  address: string;
  firmName: string;
  blocks: SignedBlock[];
  visits: SignedVisit[];
  leftOut: LeftOut[];
};

export function signedFinalContent(report: FinalReport, input: FinalReportInput, leftOut: LeftOut[]): SignedFinalReport {
  return {
    kind: input.kind,
    title: report.title,
    address: input.address,
    firmName: input.wording?.firmName ?? "",
    blocks: report.blocks.map((b) => (b.kind === "section" ? { kind: "section", id: b.id, heading: b.heading, sentences: b.sentences.map(({ text, sources }) => ({ text, sources })) } : b)),
    visits: inDateOrder(input.visits),
    leftOut,
  };
}
