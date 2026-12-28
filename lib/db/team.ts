import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { REMOVED_MEMBER } from "./dashboard";
import { isRole, type Role } from "./memberships";

export type TeamMember = {
  userId: string;
  /** null for a removed member whose profile the reader can't see (only admins see past members). */
  email: string | null;
  name: string | null;
  role: Role;
  active: boolean;
};

export type PendingInvitation = {
  id: string;
  email: string;
  role: Role;
  createdAt: string;
  /** Invitations expire after 7 days (migration 20261225000032). */
  expiresAt: string;
};

export type Team = {
  members: TeamMember[];
  invitations: PendingInvitation[];
};

/** Everyone in a firm plus its open invitations (admins; office job pages read it too, for reviewers). */
export async function getTeam(firmId: string): Promise<Team> {
  const supabase = await createSupabaseServerClient();

  const [members, invitations] = await Promise.all([
    supabase
      .from("memberships")
      .select("user_id, role, active, profiles(email, full_name)")
      .eq("firm_id", firmId)
      .order("created_at"),
    supabase
      .from("invitations")
      .select("id, email, role, created_at, expires_at")
      .eq("firm_id", firmId)
      .is("accepted_at", null)
      .is("revoked_at", null)
      .order("created_at"),
  ]);

  if (members.error) {
    throw new Error(`Could not load the team: ${members.error.message}`);
  }
  if (invitations.error) {
    throw new Error(`Could not load invitations: ${invitations.error.message}`);
  }

  return {
    members: members.data.map((row) => {
      const profile = row.profiles as unknown as { email: string; full_name: string | null } | null;
      // Admins see past members' profiles (migration 20261228000039). Anyone else reading
      // the team (or before that migration) can't see a removed member's: they show as
      // "A former team member". An active member always has one: missing is an error.
      if (!profile && row.active) {
        throw new Error(`Team member ${row.user_id} has no profile`);
      }
      if (!isRole(row.role)) {
        throw new Error(`Team member ${row.user_id} has an unknown role`);
      }
      return {
        userId: row.user_id,
        email: profile?.email ?? null,
        name: profile ? profile.full_name : REMOVED_MEMBER,
        role: row.role,
        active: row.active,
      };
    }),
    invitations: invitations.data.map((row) => {
      if (!isRole(row.role)) {
        throw new Error(`Invitation ${row.id} has an unknown role`);
      }
      return { id: row.id, email: row.email, role: row.role, createdAt: row.created_at, expiresAt: row.expires_at };
    }),
  };
}

export type InviteResult = "invited" | "already-invited";

/** Records an invitation. The sign-in email is sent separately. */
export async function createInvitation(
  firmId: string,
  email: string,
  role: Role,
): Promise<InviteResult> {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("invitations").insert({ firm_id: firmId, email, role });
  if (error) {
    if (error.code === "23505") {
      return "already-invited";
    }
    throw new Error(`Could not save the invitation: ${error.message}`);
  }
  return "invited";
}

/** Cancels an open invitation so it can no longer be accepted. */
export async function cancelInvitation(firmId: string, invitationId: string): Promise<void> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("invitations")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", invitationId)
    .eq("firm_id", firmId)
    .is("accepted_at", null)
    .is("revoked_at", null)
    .select("id");
  if (error) {
    throw new Error(`Could not cancel the invitation: ${error.message}`);
  }
  if (data.length !== 1) {
    throw new Error("That invitation was not found or is no longer open");
  }
}

/** Changes a member's role, or removes them (active = false) / brings them back. */
export async function updateMember(
  firmId: string,
  userId: string,
  change: { role: Role } | { active: boolean },
): Promise<"done" | "last-admin"> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("memberships")
    .update(change)
    .eq("firm_id", firmId)
    .eq("user_id", userId)
    .select("user_id");
  if (error) {
    // The database keeps at least one active admin per firm (migration 20261225000032).
    if (error.code === "23514" && /at least one admin/.test(error.message)) return "last-admin";
    throw new Error(`Could not update the team member: ${error.message}`);
  }
  if (data.length !== 1) {
    throw new Error("That team member was not found");
  }
  return "done";
}
