"use server";
// The owner console's actions. Each checks the session and the owner list first;
// the database functions check the owner list again.

import { notFound, redirect } from "next/navigation";
import { normalizeEmail } from "@/lib/checks/email";
import { isUuid } from "@/lib/checks/uuid";
import { amIAppOwner, createFirm, inviteFirmAdmin, isFirmStatus, NEW_FIRM_STATUSES, setFirmStatus } from "@/lib/db/owner";
import { requireUser } from "@/lib/db/session";
import { sendSignInEmail } from "@/lib/supabase/mailer";

/** What the database says when that email already has an open invitation (migration 32). */
const OPEN_INVITATION = "That email already has an open invitation";

async function requireOwner() {
  await requireUser();
  if (!(await amIAppOwner())) notFound();
}

function back(msg: string, problem?: string): never {
  redirect(`/owner?msg=${msg}${problem ? `&problem=${encodeURIComponent(problem)}` : ""}`);
}

/** Sends the sign-in link; the invitation itself is already saved. */
async function sendInvite(email: string, done: string): Promise<never> {
  let rateLimited: boolean;
  try {
    ({ rateLimited } = await sendSignInEmail(email, "live"));
  } catch (e) {
    console.error("Owner invitation email not sent:", e instanceof Error ? e.message : e);
    back("email-failed");
  }
  back(rateLimited ? "email-limited" : done);
}

export async function createCustomer(formData: FormData): Promise<void> {
  await requireOwner();
  const name = String(formData.get("name") ?? "").trim();
  const email = normalizeEmail(String(formData.get("email") ?? ""));
  const status = formData.get("status");
  if (!name) back("problem", "Type the firm's name.");
  if (!email) back("problem", "That email doesn't look right.");
  if (!isFirmStatus(status) || !NEW_FIRM_STATUSES.includes(status)) back("problem", "Pick pilot, active or test.");
  const r = await createFirm(name, email, status);
  if (!r.ok) back("problem", r.problem);
  await sendInvite(email, "created");
}

export async function inviteAdmin(formData: FormData): Promise<void> {
  await requireOwner();
  const firmId = String(formData.get("firmId") ?? "");
  const email = normalizeEmail(String(formData.get("email") ?? ""));
  if (!isUuid(firmId)) back("problem", "No such firm.");
  if (!email) back("problem", "That email doesn't look right.");
  const r = await inviteFirmAdmin(firmId, email);
  // Already invited and the link still good: send the link again (the email may not have gone out).
  if (!r.ok && r.problem === OPEN_INVITATION) await sendInvite(email, "resent");
  if (!r.ok) back("problem", r.problem);
  await sendInvite(email, "invited");
}

export async function changeStatus(formData: FormData): Promise<void> {
  await requireOwner();
  const firmId = String(formData.get("firmId") ?? "");
  const status = formData.get("status");
  const reason = String(formData.get("reason") ?? "").trim();
  if (!isUuid(firmId)) back("problem", "No such firm.");
  if (!isFirmStatus(status)) back("problem", "Pick a status.");
  if (!reason) back("problem", "Say why the status changes.");
  const r = await setFirmStatus(firmId, status, reason);
  if (!r.ok) back("problem", r.problem);
  back("status");
}
