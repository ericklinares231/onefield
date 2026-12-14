import "server-only";
// Reading saved signatures and sign-offs with the signed-in person's own client
// (row-level security: your own signatures; the firm's office or the visit's
// tech for sign-offs), and the hash that ties a sign-off to exactly what was signed.

import { createHash } from "node:crypto";
import type { SignedContent } from "@/lib/reports/signoff";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** SHA-256 of the content as built (the builders give the same JSON for the same records). */
export const contentHash = (c: SignedContent) => hashOf(c);
/** SHA-256 of any content as built (a final report, a daily log). */
export const hashOf = (c: unknown) => createHash("sha256").update(JSON.stringify(c)).digest("hex");

export type SavedSignature = { id: string; method: "drawn" | "typed"; typedName: string | null; imagePath: string; createdAt: string };

/** The signed-in person's newest saved signature, or null. */
export async function mySignature(userId: string): Promise<SavedSignature | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("user_signatures")
    .select("id, method, typed_name, image_path, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`Could not load your signature: ${error.message}`);
  return data ? { id: data.id, method: data.method, typedName: data.typed_name, imagePath: data.image_path, createdAt: data.created_at } : null;
}

export type Signoff = {
  id: string;
  signedAt: string;
  signerName: string;
  signerInitials: string;
  signerRole: "admin" | "reviewer";
  /** The signer's time zone at signing (minutes east of UTC). */
  signerUtcOffsetMinutes: number;
  contentHash: string;
  content: SignedContent;
  signaturePath: string;
};

/** A visit's sign-offs, newest first. */
export async function listSignoffs(firmId: string, visitId: string): Promise<Signoff[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("report_signoffs")
    .select("id, signed_at, signer_name, signer_initials, signer_role, signer_utc_offset_minutes, content_hash, content, signed_by, signature_id")
    .eq("firm_id", firmId)
    .eq("visit_id", visitId)
    .order("signed_at", { ascending: false });
  if (error) throw new Error(`Could not load the sign-offs: ${error.message}`);
  return data.map((r) => ({
    id: r.id,
    signedAt: r.signed_at,
    signerName: r.signer_name,
    signerInitials: r.signer_initials,
    signerRole: r.signer_role,
    signerUtcOffsetMinutes: r.signer_utc_offset_minutes,
    contentHash: r.content_hash,
    content: r.content as SignedContent,
    // The image's place is fixed by the signer and the signature (migration check), so
    // the office can use a signature whose record only its owner can read.
    signaturePath: `${r.signed_by}/${r.signature_id}.png`,
  }));
}

/** The signed-in person's full name from their profile, or null. */
export async function myFullName(userId: string): Promise<string | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("profiles").select("full_name").eq("id", userId).maybeSingle();
  if (error) throw new Error(`Could not load your name: ${error.message}`);
  return data?.full_name?.trim() || null;
}
