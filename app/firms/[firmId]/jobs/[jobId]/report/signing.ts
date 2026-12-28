import "server-only";
// Signing the final report: what it would freeze now (and its hash), what blocks
// signing, the newest signed copy and whether it still matches, the signer's
// name, titles and signature preview (reviewers and admins only).

import { listFinalSignoffs, myReportTitles } from "@/lib/db/final-reports";
import { listFinalShares } from "@/lib/db/report-shares";
import { readSignatureImage } from "@/lib/db/signoff-secret";
import { hashOf, myFullName, mySignature } from "@/lib/db/signoffs";
import { type SignedFinalReport, signedFinalContent } from "@/lib/reports/final-report-signed";
import { finalSignState, type FinalSignState } from "@/lib/checks/final-sign";
import { loadReportContext, type ReportContext } from "./context";

export function finalContent(ctx: ReportContext): SignedFinalReport {
  const leftOut = ctx.visitNotes
    .filter((n) => n.exclusion?.excluded)
    .map((n) => ({ when: n.when, who: n.who, reason: n.exclusion!.reason, by: n.exclusion!.by, at: n.exclusion!.at }));
  return signedFinalContent(ctx.report, ctx.input, leftOut);
}

export const finalBlockers = (ctx: ReportContext) => [...ctx.sourceProblems, ...ctx.report.problems];

export async function loadFinalSigning(ctx: ReportContext) {
  const content = finalContent(ctx);
  const hash = hashOf(content);
  const isOffice = ctx.firm.role !== "tech";
  const [signoffs, name, titles, sig] = await Promise.all([
    ctx.stored ? listFinalSignoffs(ctx.firm.firmId, ctx.stored.id) : Promise.resolve([]),
    isOffice ? myFullName(ctx.userId) : Promise.resolve(null),
    isOffice ? myReportTitles(ctx.userId) : Promise.resolve([]),
    isOffice ? mySignature(ctx.userId) : Promise.resolve(null),
  ]);
  const latest = signoffs[0] ?? null;
  const blockers = finalBlockers(ctx);
  const current = latest !== null && latest.contentHash === hash;
  let preview: string | null = null;
  if (isOffice && sig && !current && blockers.length === 0) {
    try {
      preview = `data:image/png;base64,${Buffer.from(await readSignatureImage(sig.imagePath)).toString("base64")}`;
    } catch (e) {
      console.error(`Signature preview unavailable: ${String(e)}`);
    }
  }
  // What was sent (office only) is a side list: if it can't load, signing still works.
  // null: couldn't load (said on screen); undefined: not for techs.
  let sent: Awaited<ReturnType<typeof listFinalShares>> | null | undefined = undefined;
  if (isOffice) {
    sent = null;
    try {
      sent = await listFinalShares(ctx.firm.firmId, signoffs.map((s) => s.id));
    } catch (e) {
      console.error(`Sent list unavailable: ${String(e)}`);
    }
  }
  return { hash, blockers, isOffice, latest, current, signoffs, name, titles, hasSignature: sig !== null, preview, sent };
}

/**
 * For the Dashboard: whether a job's final report (one with a description written) is
 * waiting for a signature, given its newest signed copy's hash (lib/checks/final-sign.ts).
 */
export async function finalReportToSign(firmId: string, jobId: string, latestHash: string | null): Promise<FinalSignState | null> {
  const ctx = await loadReportContext(firmId, jobId);
  if (!ctx.stored?.sections) return null;
  return finalSignState(latestHash, hashOf(finalContent(ctx)), finalBlockers(ctx));
}
