"use server";
// Saves the signed-in person's full name, then goes back where they came from.

import { redirect } from "next/navigation";
import { checkPersonName, safeNext } from "@/lib/checks/person-name";
import { saveMyName } from "@/lib/db/my-name";
import { requireUser } from "@/lib/db/session";

export type NameState = { problem: string | null };

export async function saveName(_prev: NameState, formData: FormData): Promise<NameState> {
  const user = await requireUser();
  const checked = checkPersonName(String(formData.get("name") ?? ""));
  if (!checked.ok) return { problem: checked.problem };
  try {
    await saveMyName(user.id, checked.name);
  } catch (e) {
    // Keep what was typed on screen (field rule): never lose it on an error.
    console.error("Name not saved:", e instanceof Error ? e.message : e);
    return { problem: "Not saved. Check your connection and tap Save my name again." };
  }
  const next = safeNext(formData.get("next"));
  redirect(next === "/" ? "/?msg=name-saved" : next);
}
