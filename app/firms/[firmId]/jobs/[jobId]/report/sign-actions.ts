"use server";
// Signing the final report (reviewers and admins), and the titles printed under
// the signer's name. Signs exactly what was on screen: the hash and the version
// must match the report as it is now. Written by the server only; the database
// checks the signer, the signature and the version again.

import { revalidatePath } from "next/cache";
import { requireFirmRole } from "@/lib/db/memberships";
import { getFinalReport, listFinalSignoffs, saveMyReportTitles } from "@/lib/db/final-reports";
import { recordFinalShare } from "@/lib/db/report-shares";
import { isSendMethod, type SendMethod } from "@/lib/send-method";
import { writeFinalSignoff } from "@/lib/db/signoff-secret";
import { hashOf, myFullName, mySignature } from "@/lib/db/signoffs";
import { myReportTitles } from "@/lib/db/final-reports";
import { loadReportContext, requireReportJob } from "./context";
import { finalBlockers, finalContent } from "./signing";

type Result = { ok: true } | { ok: false; message: string };
const path = (firmId: string, jobId: string) => `/firms/${firmId}/jobs/${jobId}/report`;

export async function saveTitles(firmId: string, jobId: string, text: string): Promise<Result> {
  const { userId } = await requireReportJob(firmId, jobId);
  await requireFirmRole(userId, firmId, ["admin", "reviewer"]);
  const titles = String(text ?? "").split(/\r?\n/).map((t) => t.trim()).filter(Boolean);
  if (titles.length > 4 || titles.some((t) => t.length > 70)) return { ok: false, message: "Up to 4 titles, 70 characters each." };
  try {
    await saveMyReportTitles(userId, titles);
  } catch (e) {
    console.error("Titles not saved:", e instanceof Error ? e.message : "unknown error");
    return { ok: false, message: "Not saved, tap to retry." };
  }
  revalidatePath(path(firmId, jobId));
  return { ok: true };
}

export async function signFinalReport(firmId: string, jobId: string, shownHash: string, version: number, utcOffsetMinutes: number): Promise<Result> {
  const { userId } = await requireReportJob(firmId, jobId);
  const me = await requireFirmRole(userId, firmId, ["admin", "reviewer"]);
  if (!Number.isInteger(utcOffsetMinutes) || utcOffsetMinutes < -840 || utcOffsetMinutes > 840) return { ok: false, message: "Something went wrong. Reload the page." };
  const ctx = await loadReportContext(firmId, jobId);
  const [name, titles, signature] = await Promise.all([myFullName(userId), myReportTitles(userId), mySignature(userId)]);
  if (!name) return { ok: false, message: "Add your full name first (Your name, on the home screen): it goes under your signature." };
  if (!signature) return { ok: false, message: "Set up your signature first." };
  if (!ctx.stored) return { ok: false, message: "Draft the report first." };
  const blockers = finalBlockers(ctx);
  if (blockers.length) return { ok: false, message: `Not ready to sign:\n- ${blockers.join("\n- ")}` };
  const content = finalContent(ctx);
  const hash = hashOf(content);
  if (hash !== shownHash || ctx.stored.version !== version) return { ok: false, message: "The report changed while you were reading it. Reload the page and check it again." };
  // Already signed as it is (another tab, a second tap): nothing new to sign.
  const latest = (await listFinalSignoffs(firmId, ctx.stored.id))[0];
  if (latest?.contentHash === hash) {
    revalidatePath(path(firmId, jobId));
    return { ok: true };
  }
  const saved = await writeFinalSignoff({
    id: crypto.randomUUID(),
    firm_id: firmId,
    job_id: jobId,
    report_id: ctx.stored.id,
    report_version: version,
    signed_by: userId,
    signer_name: name,
    signer_titles: titles,
    signer_role: me.role === "admin" ? "admin" : "reviewer",
    signature_id: signature.id,
    signer_utc_offset_minutes: utcOffsetMinutes,
    content,
    content_hash: hash,
  });
  if (!saved.ok) {
    if (saved.code === "42501") return { ok: false, message: "You can't sign for this firm (only its reviewers and admins can). Ask your admin." };
    if (saved.code === "40001") return { ok: false, message: "The report changed since it was opened. Reload and sign again." };
    console.error(`Could not save a final report sign-off: ${saved.message}`);
    return { ok: false, message: "Not signed. Try again in a moment." };
  }
  revalidatePath(path(firmId, jobId));
  return { ok: true };
}

/** Notes that a signed final report was sent (the phone's share sheet, or the email app); never to whom. */
export async function recordFinalReportSent(firmId: string, jobId: string, signoffId: string, method: SendMethod): Promise<Result> {
  const { userId } = await requireReportJob(firmId, jobId);
  await requireFirmRole(userId, firmId, ["admin", "reviewer"]);
  if (!isSendMethod(method)) return { ok: false, message: "Something went wrong. Reload the page." };
  const report = await getFinalReport(firmId, jobId);
  if (!report || !(await listFinalSignoffs(firmId, report.id)).some((s) => s.id === signoffId)) return { ok: false, message: "That signed copy wasn't found. Reload the page." };
  const r = await recordFinalShare(firmId, signoffId, userId, method);
  if (r.ok) revalidatePath(path(firmId, jobId));
  return r;
}
