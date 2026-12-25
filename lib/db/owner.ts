import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";

// The owner console's reads and writes. Every one goes through a database function
// that checks the owner list first (migration 20261225000032); the app checks too.

export type FirmStatus = "pilot" | "active" | "suspended" | "leaving" | "test";
export const FIRM_STATUSES: readonly FirmStatus[] = ["pilot", "active", "suspended", "leaving", "test"];
export const NEW_FIRM_STATUSES: readonly FirmStatus[] = ["pilot", "active", "test"];

export function isFirmStatus(v: unknown): v is FirmStatus {
  return typeof v === "string" && (FIRM_STATUSES as readonly string[]).includes(v);
}

/** One firm as the owner sees it: counts and done / not done, never its data. */
export type OwnerFirm = {
  firmId: string;
  name: string;
  status: FirmStatus;
  createdAt: string;
  admins: number;
  reviewers: number;
  techs: number;
  openAdminInvites: number;
  /** Only while the firm has no admin yet and one is invited. */
  waitingAdmin: { email: string; expiresAt: string } | null;
  setup: { wording: boolean; minimums: boolean; signer: boolean };
  last30: { visits: number; signedLogs: number; failedSaves: number };
};

export type OwnerLogLine = { at: string; action: string; firmName: string; detail: string };

/** Is the signed-in person the app owner? */
export async function amIAppOwner(): Promise<boolean> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("am_i_app_owner");
  if (error) throw new Error(`Could not check the owner list: ${error.message}`);
  return data === true;
}

type FirmRow = {
  firm_id: string;
  name: string;
  status: FirmStatus;
  created_at: string;
  admins: number;
  reviewers: number;
  techs: number;
  open_admin_invites: number;
  waiting_admin_email: string | null;
  waiting_admin_expires: string | null;
  has_wording: boolean;
  has_minimums: boolean;
  has_signer: boolean;
  visits_30d: number;
  signed_logs_30d: number;
  failed_saves_30d: number;
};

export async function listOwnerFirms(): Promise<OwnerFirm[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("owner_firms");
  if (error) throw new Error(`Could not load the firms: ${error.message}`);
  return ((data ?? []) as FirmRow[]).map((r) => ({
    firmId: r.firm_id,
    name: r.name,
    status: r.status,
    createdAt: r.created_at,
    admins: r.admins,
    reviewers: r.reviewers,
    techs: r.techs,
    openAdminInvites: r.open_admin_invites,
    waitingAdmin: r.waiting_admin_email && r.waiting_admin_expires ? { email: r.waiting_admin_email, expiresAt: r.waiting_admin_expires } : null,
    setup: { wording: r.has_wording, minimums: r.has_minimums, signer: r.has_signer },
    last30: { visits: r.visits_30d, signedLogs: r.signed_logs_30d, failedSaves: r.failed_saves_30d },
  }));
}

export async function listOwnerLog(): Promise<OwnerLogLine[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("owner_log");
  if (error) throw new Error(`Could not load the owner log: ${error.message}`);
  return ((data ?? []) as { at: string; action: string; firm_name: string; detail: string }[]).map((r) => ({
    at: r.at,
    action: r.action,
    firmName: r.firm_name,
    detail: r.detail,
  }));
}

export type OwnerResult = { ok: true } | { ok: false; problem: string };

/** The database's refusal as plain words (its messages are written for people). */
function refusal(error: { code?: string; message: string }): OwnerResult {
  if (error.code === "23514" || error.code === "23505" || error.code === "P0002") return { ok: false, problem: error.message };
  if (error.code === "42501") return { ok: false, problem: "Only the app owner can do this." };
  throw new Error(error.message);
}

export async function createFirm(name: string, adminEmail: string, status: FirmStatus): Promise<OwnerResult> {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("owner_create_firm", { p_name: name, p_admin_email: adminEmail, p_status: status });
  return error ? refusal(error) : { ok: true };
}

export async function inviteFirmAdmin(firmId: string, email: string): Promise<OwnerResult> {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("owner_invite_admin", { p_firm: firmId, p_email: email });
  return error ? refusal(error) : { ok: true };
}

export async function setFirmStatus(firmId: string, status: FirmStatus, reason: string): Promise<OwnerResult> {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("owner_set_firm_status", { p_firm: firmId, p_status: status, p_reason: reason });
  return error ? refusal(error) : { ok: true };
}
