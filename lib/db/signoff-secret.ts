import "server-only";
// The only writes for signatures and sign-offs, made with the secret key
// (lib/supabase/secret.ts): a checked signature image and its record, a
// sign-off with its frozen content, and reading a signature image to put it in
// the Word or PDF file. Callers have already checked the session, the role and
// the visit with the user's own client; the database checks again (migration
// 20261213000023).

import { createSupabaseSecretClient } from "@/lib/supabase/secret";

export const SIGNATURE_BUCKET = "signatures";

export async function writeSignature(row: { id: string; user_id: string; method: "drawn" | "typed"; typed_name: string | null }, png: Uint8Array): Promise<void> {
  const secret = createSupabaseSecretClient();
  const path = `${row.user_id}/${row.id}.png`;
  const up = await secret.storage.from(SIGNATURE_BUCKET).upload(path, new Blob([png as BlobPart], { type: "image/png" }), { contentType: "image/png", upsert: false });
  if (up.error) throw new Error(`Could not store the signature: ${up.error.message}`);
  const { error } = await secret.from("user_signatures").insert({ ...row, image_path: path, bytes: png.length });
  if (error) throw new Error(`Could not save the signature: ${error.message}`);
}

export async function writeSignoff(row: {
  id: string;
  firm_id: string;
  job_id: string;
  visit_id: string;
  signed_by: string;
  signer_name: string;
  signer_initials: string;
  signer_role: "admin" | "reviewer";
  signature_id: string;
  content: unknown;
  content_hash: string;
}): Promise<{ ok: true } | { ok: false; message: string }> {
  const { error } = await createSupabaseSecretClient().from("report_signoffs").insert({ ...row, kind: "daily_log" });
  return error ? { ok: false, message: error.message } : { ok: true };
}

/** A saved signature's image, to put in the signed file. */
export async function readSignatureImage(imagePath: string): Promise<Uint8Array> {
  const { data, error } = await createSupabaseSecretClient().storage.from(SIGNATURE_BUCKET).download(imagePath);
  if (error || !data) throw new Error(`Could not read the signature image: ${error?.message ?? "missing"}`);
  return new Uint8Array(await data.arrayBuffer());
}
