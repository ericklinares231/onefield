"use server";

import { revalidatePath } from "next/cache";
import { requireFirmRole } from "@/lib/db/memberships";
import { saveFirmWording } from "@/lib/db/final-reports";
import { requireUser } from "@/lib/db/session";
import { readWording, WORDING_FIELDS } from "@/lib/reports/firm-wording";

export type WordingState = { status: "idle" } | { status: "saved" } | { status: "problems"; problems: string[] } | { status: "error"; message: string };

/** Saves the firm's report wording (admins; the database checks it again). Typed text stays in the boxes on a problem. */
export async function saveWording(firmId: string, _prev: WordingState, formData: FormData): Promise<WordingState> {
  const user = await requireUser();
  await requireFirmRole(user.id, firmId, ["admin"]);
  const keys = WORDING_FIELDS.flatMap((g) => g.fields.map((f) => f.key));
  const read = readWording(Object.fromEntries(keys.map((k) => [k, String(formData.get(k) ?? "")])));
  if (!read.ok) return { status: "problems", problems: read.problems };
  try {
    await saveFirmWording(firmId, user.id, read.wording);
  } catch (e) {
    console.error("Report wording not saved:", e instanceof Error ? e.message : "unknown error");
    return { status: "error", message: "Not saved. Check the connection and tap Save again; your text is still here." };
  }
  revalidatePath(`/firms/${firmId}/report-wording`);
  return { status: "saved" };
}
