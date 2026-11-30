"use server";

import { workerLabel } from "@/lib/checks/worker";
import { requireFirmRole } from "@/lib/db/memberships";
import { listVisitSamples } from "@/lib/db/samples";
import { requireUser } from "@/lib/db/session";
import { getVisit } from "@/lib/db/visits";
import { listJobWorkers, revealWorkerIdentities } from "@/lib/db/workers";

export type RevealedWorker =
  | { label: string; name: string; last4: string }
  /** Why there's nothing to show, in plain words for the reviewer. */
  | { label: string; note: string };

/**
 * The names and SSN last 4 of the workers on this visit's samples, for the
 * firm's reviewer or admin only. Each view is logged before anything is read
 * (lib/db/workers.ts). Never cached; never sent to the AI.
 */
export async function revealVisitWorkers(firmId: string, jobId: string, visitId: string): Promise<{ ok: true; workers: RevealedWorker[] } | { ok: false; message: string }> {
  const user = await requireUser();
  await requireFirmRole(user.id, firmId, ["admin", "reviewer"]);
  const visit = await getVisit(firmId, jobId, visitId);
  if (!visit) return { ok: false, message: "This visit wasn't found." };
  const [samples, workers] = await Promise.all([listVisitSamples(firmId, visitId), listJobWorkers(firmId, jobId)]);
  const onVisit = workers.filter((w) => samples.some((s) => s.workerId === w.id));
  try {
    const found = await revealWorkerIdentities(firmId, onVisit.filter((w) => !w.identityDeletedAt).map((w) => w.id));
    return {
      ok: true,
      workers: onVisit.map((w) => {
        const label = workerLabel(w);
        if (w.identityDeletedAt) return { label, note: "identity deleted on the firm's schedule" };
        const id = found.find((f) => f.workerId === w.id);
        if (!id) return { label, note: "no name and SSN last 4 on record. Ask the tech who took the sample." };
        if ("unreadable" in id) return { label, note: "the stored details can't be read (damaged, or saved with another key). Tell your admin." };
        return { label, name: id.name, last4: id.last4 };
      }),
    };
  } catch (e) {
    console.error("Worker identities not shown:", e instanceof Error ? e.message : "unknown error");
    return { ok: false, message: "Worker names couldn't be shown right now. Try again; if it keeps failing, tell your admin." };
  }
}
