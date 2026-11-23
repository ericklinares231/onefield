"use server";
// The server action every field screen calls to save. It checks who is
// asking, then hands over to saveFieldEntry.
import { requireFirmRole } from "./memberships";
import { requireUser } from "./session";
import { saveFieldEntry } from "./field-save";
import type { FieldSaveContext, FieldSaveRequest, FieldSaveResult } from "./field-save-types";

export async function fieldSaveAction(
  firmId: string,
  request: FieldSaveRequest,
  context: FieldSaveContext,
): Promise<FieldSaveResult> {
  const user = await requireUser();
  await requireFirmRole(user.id, firmId, ["admin", "reviewer", "tech"]);
  return saveFieldEntry(firmId, request, context);
}
