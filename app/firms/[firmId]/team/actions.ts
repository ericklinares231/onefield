"use server";

import { redirect } from "next/navigation";
import { normalizeEmail } from "@/lib/checks/email";
import { isRole, requireFirmRole } from "@/lib/db/memberships";
import { requireUser } from "@/lib/db/session";
import { cancelInvitation, createInvitation, updateMember } from "@/lib/db/team";
import { clearIncomingOfMember } from "@/lib/db/photo-secret";
import { isUuid } from "@/lib/checks/uuid";
import { sendSignInEmail } from "@/lib/supabase/mailer";

// Every action here first checks that the signed-in person is an admin of
// this firm. The database's security rules check it again.

async function requireAdmin(firmId: string) {
  const user = await requireUser();
  await requireFirmRole(user.id, firmId, ["admin"]);
  return user;
}

function back(firmId: string, message: string): never {
  redirect(`/firms/${firmId}/team?msg=${message}`);
}

export async function inviteMember(firmId: string, formData: FormData): Promise<void> {
  await requireAdmin(firmId);

  const email = normalizeEmail(String(formData.get("email") ?? ""));
  const role = formData.get("role");
  if (!email) back(firmId, "bad-email");
  if (!isRole(role)) back(firmId, "bad-role");

  const result = await createInvitation(firmId, email, role);
  if (result === "already-invited") back(firmId, "already-invited");

  let rateLimited: boolean;
  try {
    ({ rateLimited } = await sendSignInEmail(email, "live"));
  } catch (e) {
    // Shows in the server logs (Vercel → Logs), e.g. a missing LIVE_APP_URL setting.
    console.error("Invitation email not sent:", e instanceof Error ? e.message : e);
    back(firmId, "email-failed");
  }
  back(firmId, rateLimited ? "email-limited" : "invited");
}

export async function cancelInvite(firmId: string, formData: FormData): Promise<void> {
  await requireAdmin(firmId);
  const invitationId = String(formData.get("invitationId") ?? "");
  await cancelInvitation(firmId, invitationId);
  back(firmId, "cancelled");
}

export async function changeRole(firmId: string, formData: FormData): Promise<void> {
  const me = await requireAdmin(firmId);
  const userId = String(formData.get("userId") ?? "");
  const role = formData.get("role");
  if (!isRole(role)) back(firmId, "bad-role");
  if (userId === me.id) back(firmId, "not-yourself");
  if ((await updateMember(firmId, userId, { role })) === "last-admin") back(firmId, "last-admin");
  back(firmId, "role-changed");
}

export async function setMemberActive(firmId: string, formData: FormData): Promise<void> {
  const me = await requireAdmin(firmId);
  const userId = String(formData.get("userId") ?? "");
  const active = formData.get("active") === "true";
  if (userId === me.id) back(firmId, "not-yourself");
  if ((await updateMember(firmId, userId, { active })) === "last-admin") back(firmId, "last-admin");
  // Photos they had uploaded but not saved: no longer theirs to finish (the storage rules
  // already refuse them); deleted now, as a check-out would.
  if (!active && isUuid(userId)) await clearIncomingOfMember(firmId, userId);
  back(firmId, active ? "restored" : "removed");
}
