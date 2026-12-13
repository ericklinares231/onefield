"use server";
// Saving the signed-in reviewer's or admin's signature (drawn, or typed and
// written in cursive on the phone). The image is checked here (a small PNG,
// hidden text removed) and written by the server only.

import { cleanPhoto, photoKind } from "@/lib/checks/photo-file";
import { listMyFirms } from "@/lib/db/memberships";
import { requireUser } from "@/lib/db/session";
import { writeSignature } from "@/lib/db/signoff-secret";

const MAX_BYTES = 512 * 1024;

export async function saveMySignature(input: { png: string; method: "drawn" | "typed"; typedName: string | null }): Promise<{ ok: true } | { ok: false; message: string }> {
  const user = await requireUser();
  const firms = await listMyFirms(user.id);
  if (!firms.some((f) => f.role === "admin" || f.role === "reviewer")) return { ok: false, message: "Only reviewers and admins sign reports." };
  if (input.method !== "drawn" && input.method !== "typed") return { ok: false, message: "Something went wrong. Reload the page." };
  const typedName = input.method === "typed" ? (input.typedName ?? "").trim().slice(0, 120) : null;
  if (input.method === "typed" && !typedName) return { ok: false, message: "Type your name." };

  const m = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(input.png ?? "");
  if (!m) return { ok: false, message: "The signature couldn't be read. Try again." };
  const bytes = new Uint8Array(Buffer.from(m[1], "base64"));
  if (bytes.length > MAX_BYTES || photoKind(bytes) !== "png") return { ok: false, message: "The signature couldn't be read. Try again." };
  // Picture size from the PNG header: a signature, not a photo.
  const view = new DataView(bytes.buffer, bytes.byteOffset);
  const width = view.getUint32(16);
  const height = view.getUint32(20);
  if (width < 50 || height < 20 || width > 2000 || height > 1000) return { ok: false, message: "The signature couldn't be read. Try again." };
  const cleaned = cleanPhoto(bytes);
  if (!cleaned.ok) return { ok: false, message: "The signature couldn't be read. Try again." };

  const saved = await writeSignature({ id: crypto.randomUUID(), user_id: user.id, method: input.method, typed_name: typedName }, cleaned.bytes);
  if (!saved.ok) {
    console.error(`Could not save a signature: ${saved.message}`);
    return { ok: false, message: "Not saved. Try again in a moment." };
  }
  return { ok: true };
}
